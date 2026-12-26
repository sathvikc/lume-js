import ts from 'typescript';

const imports = {
  'lume-js': new Set(['state', 'bindDom', 'batch']),
  'lume-js/handlers': new Set(['show', 'classToggle', 'stringAttr', 'ariaAttr']),
  'lume-js/addons': new Set(['computed'])
};
const binary = new Set(['+', '-', '*', '/', '%', '<', '<=', '>', '>=', '===', '!==', '&&', '||', '??']);
const reservedKeys = new Set([...Object.getOwnPropertyNames(Object.prototype), 'prototype']);
const quote = JSON.stringify;

function diagnostic(file, node, message) {
  const { line, character } = file.getLineAndCharacterOfPosition(node.getStart(file));
  throw new Error(`${file.fileName}:${line + 1}:${character + 1}: ${message}`);
}

function identifier(node, name) {
  return node && ts.isIdentifier(node) && node.text === name;
}

function namedCall(node, name) {
  return ts.isCallExpression(node) && !node.questionDotToken && !node.typeArguments && identifier(node.expression, name);
}

function method(node, name) {
  return ts.isCallExpression(node) && !node.questionDotToken && !node.typeArguments &&
    ts.isPropertyAccessExpression(node.expression) && !node.expression.questionDotToken &&
    identifier(node.expression.name, name) && ts.isIdentifier(node.expression.expression);
}

function arrow(node) {
  return ts.isArrowFunction(node) && !node.modifiers?.length && !node.typeParameters && !node.type &&
    node.parameters.length === 0 && ts.isBlock(node.body);
}

function propertyName(node, fail) {
  if (!ts.isIdentifier(node) && !ts.isStringLiteral(node)) fail(node, 'Use literal property names, not a computed key.');
  return node.text;
}

function objectProperties(node, fail) {
  if (!ts.isObjectLiteralExpression(node)) fail(node, 'Use a flat object literal.');
  const props = new Map();
  for (const p of node.properties) {
    if (!ts.isPropertyAssignment(p)) fail(p, 'Object spread, shorthand, methods and accessors are unsupported.');
    const key = propertyName(p.name, fail);
    if (props.has(key)) fail(p, 'Duplicate object key.');
    props.set(key, p.initializer);
  }
  return props;
}

function literal(node) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return quote(node.text);
  if (ts.isNumericLiteral(node)) return String(Number(node.text));
  if (node.kind === ts.SyntaxKind.TrueKeyword) return 'true';
  if (node.kind === ts.SyntaxKind.FalseKeyword) return 'false';
  if (node.kind === ts.SyntaxKind.NullKeyword) return 'null';
  if (ts.isIdentifier(node) && ['undefined', 'NaN', 'Infinity'].includes(node.text)) return node.text;
  return null;
}

function initialValue(node, fail) {
  const value = literal(node);
  if (value !== null) return value;
  if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(node.operand)) {
    return '-' + literal(node.operand);
  }
  fail(node, 'Initial state must contain only primitive literals (no nested values, calls or functions).');
}

function assertImport(ctx, node, name) {
  if (!ctx.imported.has(name)) ctx.fail(node, `Import ${name} by its canonical name.`);
}

function readKey(ctx, node) {
  if (!ts.isPropertyAccessExpression(node) || node.questionDotToken || !identifier(node.expression, ctx.store) ||
      !ctx.keys.has(node.name.text)) {
    ctx.fail(node, 'Use a declared flat store.key; dynamic, nested or escaped state is unsupported.');
  }
  return node.name.text;
}

function expression(ctx, node) {
  const value = literal(node);
  if (value !== null) return value;
  if (ts.isPropertyAccessExpression(node)) {
    const computed = !node.questionDotToken && ts.isIdentifier(node.expression) && ctx.computeds.get(node.expression.text);
    if (computed && node.name.text === 'value') {
      if (ctx.derivation) ctx.fail(node, 'A computed.value read is not a reactive store dependency; chain through an earlier bridge key.');
      return `derivedValues[${computed.index}]`;
    }
    const key = readKey(ctx, node);
    ctx.derivation?.add(key);
    return `values[${quote(key)}]`;
  }
  if (ts.isParenthesizedExpression(node)) return `(${expression(ctx, node.expression)})`;
  if (ts.isBinaryExpression(node) && binary.has(node.operatorToken.getText(ctx.file))) {
    if (ctx.derivation && ['&&', '||', '??'].includes(node.operatorToken.getText(ctx.file))) {
      ctx.fail(node, 'Short-circuit reads can change computed dependencies; use a fixed primitive expression.');
    }
    return `(${expression(ctx, node.left)} ${node.operatorToken.getText(ctx.file)} ${expression(ctx, node.right)})`;
  }
  if (ts.isConditionalExpression(node)) {
    if (ctx.derivation) ctx.fail(node, 'Conditional computed dependencies are unsupported; use a fixed primitive expression.');
    return `(${expression(ctx, node.condition)} ? ${expression(ctx, node.whenTrue)} : ${expression(ctx, node.whenFalse)})`;
  }
  if (ts.isPrefixUnaryExpression(node) && [ts.SyntaxKind.ExclamationToken, ts.SyntaxKind.PlusToken, ts.SyntaxKind.MinusToken].includes(node.operator)) {
    return `(${ts.tokenToString(node.operator)}${expression(ctx, node.operand)})`;
  }
  ctx.fail(node, 'Unsupported expression. Use primitive literals, fixed store reads and the documented operators.');
}

function writableKey(ctx, node) {
  const key = readKey(ctx, node);
  if (ctx.derivedTargets.has(key)) ctx.fail(node, 'A computed bridge key is read-only outside its subscription.');
  return key;
}

function write(ctx, node) {
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
    return `set(${quote(writableKey(ctx, node.left))}, ${expression(ctx, node.right)});`;
  }
  if ((ts.isPostfixUnaryExpression(node) || ts.isPrefixUnaryExpression(node)) &&
      [ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(node.operator)) {
    const key = quote(writableKey(ctx, node.operand));
    return `set(${key}, Number(values[${key}]) ${node.operator === ts.SyntaxKind.PlusPlusToken ? '+' : '-'} 1);`;
  }
  ctx.fail(node, 'Only fixed-key assignments and ++/-- statements are supported.');
}

function block(ctx, node, insideBatch = false) {
  if (!ts.isBlock(node)) ctx.fail(node, 'Use a block body.');
  return node.statements.map(statement => action(ctx, statement, insideBatch)).join('\n');
}

function action(ctx, node, insideBatch) {
  if (ts.isIfStatement(node)) {
    const no = node.elseStatement ? ` else {\n${block(ctx, node.elseStatement, insideBatch)}\n}` : '';
    return `if (${expression(ctx, node.expression)}) {\n${block(ctx, node.thenStatement, insideBatch)}\n}${no}`;
  }
  if (!ts.isExpressionStatement(node)) ctx.fail(node, 'Listener bodies support only assignments, if/else blocks and synchronous batch().');
  const call = node.expression;
  if (namedCall(call, 'batch')) {
    assertImport(ctx, call, 'batch');
    if (insideBatch || call.arguments.length !== 1 || !arrow(call.arguments[0])) {
      ctx.fail(call, 'Use a non-nested, synchronous batch(() => { ... }) block.');
    }
    ctx.usesBatch = true;
    return `runBatch(() => {\n${block(ctx, call.arguments[0].body, true)}\n});`;
  }
  return write(ctx, call);
}

function importNames(ctx, node) {
  const spec = node.moduleSpecifier;
  const clause = node.importClause;
  if (!ts.isStringLiteral(spec) || !Object.hasOwn(imports, spec.text) ||
      node.attributes || !clause || clause.isTypeOnly || clause.name || !clause.namedBindings ||
      !ts.isNamedImports(clause.namedBindings)) ctx.fail(node, 'Use named imports from lume-js, supported lume-js/handlers, or computed from lume-js/addons only.');
  for (const item of clause.namedBindings.elements) {
    const name = item.name.text;
    if (item.isTypeOnly || item.propertyName || !imports[spec.text].has(name) || ctx.names.has(name)) {
      ctx.fail(item, `Unsupported or repeated import "${name}". Use canonical names; no other modules or addons.`);
    }
    ctx.imported.add(name);
    ctx.names.add(name);
  }
}

function declaration(ctx, node) {
  if (!node || !ts.isVariableStatement(node) || node.modifiers?.length ||
      !(node.declarationList.flags & ts.NodeFlags.Const) || node.declarationList.declarations.length !== 1) {
    ctx.fail(node || ctx.file, 'Expected one const declaration.');
  }
  const d = node.declarationList.declarations[0];
  if (!ts.isIdentifier(d.name) || !d.initializer || d.type || d.exclamationToken || ctx.names.has(d.name.text) ||
      ['undefined', 'NaN', 'Infinity'].includes(d.name.text)) {
    ctx.fail(d, 'Use a unique local identifier initialized directly; no shadowing or destructuring.');
  }
  ctx.names.add(d.name.text);
  return { name: d.name.text, value: d.initializer };
}

function stateDeclaration(ctx, node) {
  const { name, value } = declaration(ctx, node);
  assertImport(ctx, value, 'state');
  if (!namedCall(value, 'state') || value.arguments.length !== 1) ctx.fail(value, 'First declare const store = state({ ... }).');
  ctx.store = name;
  ctx.initial = [];
  for (const [key, val] of objectProperties(value.arguments[0], ctx.fail)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) || reservedKeys.has(key)) ctx.fail(val, `Reserved or unsupported state key "${key}".`);
    ctx.keys.add(key);
    ctx.initial.push([key, initialValue(val, ctx.fail)]);
  }
  if (!ctx.keys.size) ctx.fail(value, 'Declare at least one state key.');
}

// Only pure, statically observed expressions and a single immediate bridge
// into a declared store key. Lume's own computed.value getter is not reactive.
function computationBody(ctx, node) {
  if (!ts.isArrowFunction(node) || node.modifiers?.length || node.typeParameters || node.type || node.parameters.length) {
    ctx.fail(node, 'Use computed(() => fixedPrimitiveExpression), without async or parameters.');
  }
  if (!ts.isBlock(node.body)) return node.body;
  if (node.body.statements.length !== 1 || !ts.isReturnStatement(node.body.statements[0]) || !node.body.statements[0].expression) {
    ctx.fail(node, 'A computed block may only return one fixed primitive expression; no effects or throws.');
  }
  return node.body.statements[0].expression;
}

function bridgeTarget(ctx, node, computedName) {
  if (!node || !ts.isExpressionStatement(node) || !method(node.expression, 'subscribe') ||
      !identifier(node.expression.expression.expression, computedName) || node.expression.arguments.length !== 1) {
    ctx.fail(node || ctx.file, 'Immediately subscribe the computed with computed.subscribe(value => { store.key = value; }).');
  }
  const cb = node.expression.arguments[0];
  if (!ts.isArrowFunction(cb) || cb.modifiers?.length || cb.typeParameters || cb.type || cb.parameters.length !== 1) {
    ctx.fail(cb, 'Use one synchronous computed subscriber parameter.');
  }
  const p = cb.parameters[0];
  if (!ts.isIdentifier(p.name) || p.initializer || p.type || p.dotDotDotToken || p.questionToken ||
      p.modifiers?.length || ctx.names.has(p.name.text)) ctx.fail(p, 'Use a distinct plain subscriber parameter.');
  let assignment = cb.body;
  if (ts.isBlock(assignment)) {
    if (assignment.statements.length !== 1 || !ts.isExpressionStatement(assignment.statements[0])) {
      ctx.fail(cb, 'A computed subscriber must only forward its value to one store key.');
    }
    assignment = assignment.statements[0].expression;
  }
  if (!ts.isBinaryExpression(assignment) || assignment.operatorToken.kind !== ts.SyntaxKind.EqualsToken ||
      !identifier(assignment.right, p.name.text)) ctx.fail(cb, 'A computed subscriber must only forward its value to one store key.');
  return readKey(ctx, assignment.left);
}

function isComputedDeclaration(node) {
  return node && ts.isVariableStatement(node) && node.declarationList.declarations.length === 1 &&
    node.declarationList.declarations[0].initializer && namedCall(node.declarationList.declarations[0].initializer, 'computed');
}

function computedDeclaration(ctx, node, subscription) {
  const { name, value } = declaration(ctx, node);
  assertImport(ctx, value, 'computed');
  if (value.arguments.length !== 1) ctx.fail(value, 'computed needs one synchronous pure arrow.');
  if (ctx.computeds.size >= 16) ctx.fail(value, 'At most sixteen static computed bridges per island.');
  const deps = new Set();
  ctx.derivation = deps;
  const code = expression(ctx, computationBody(ctx, value.arguments[0]));
  ctx.derivation = null;
  if (!deps.size) ctx.fail(value, 'A computed bridge must read a fixed store dependency; use a literal for a constant.');
  const target = bridgeTarget(ctx, subscription, name);
  if (ctx.derivedTargets.has(target)) ctx.fail(subscription, 'A computed bridge key must have one owner.');
  const record = { name, index: ctx.computeds.size, deps: [...deps], target, code, node: value };
  ctx.computeds.set(name, record);
  ctx.derivedTargets.set(target, record.index);
}

function validateComputedGraph(ctx) {
  for (const record of ctx.computeds.values()) {
    if (record.deps.some(key => ctx.derivedTargets.has(key) && ctx.derivedTargets.get(key) >= record.index)) {
      ctx.fail(record.node, 'Computed bridge cycles and forward dependencies are unsupported; declare each derived key before its consumers.');
    }
  }
}

function handler(ctx, node) {
  if (identifier(node, 'show')) {
    assertImport(ctx, node, 'show');
    return { kind: 'show', names: [], node };
  }
  for (const kind of ['classToggle', 'stringAttr', 'ariaAttr']) {
    if (!namedCall(node, kind)) continue;
    assertImport(ctx, node, kind);
    if (!node.arguments.length || (kind !== 'classToggle' && node.arguments.length !== 1) ||
        !node.arguments.every(ts.isStringLiteral)) ctx.fail(node, 'Handler arguments must be literal strings.');
    return { kind, names: node.arguments.map(n => n.text), node };
  }
  ctx.fail(node, 'Unsupported handler. Use show, classToggle, stringAttr or ariaAttr with approved literal names.');
}

function binderDeclaration(ctx, node) {
  const { name, value } = declaration(ctx, node);
  assertImport(ctx, value, 'bindDom');
  if (!namedCall(value, 'bindDom') || value.arguments.length !== 3 ||
      !identifier(value.arguments[0], 'root') || !identifier(value.arguments[1], ctx.store)) {
    ctx.fail(value, 'After state and optional computed bridges, declare const unbind = bindDom(root, store, { immediate: true, ... }).');
  }
  const options = objectProperties(value.arguments[2], ctx.fail);
  if (options.get('immediate')?.kind !== ts.SyntaxKind.TrueKeyword ||
      [...options.keys()].some(k => k !== 'immediate' && k !== 'handlers')) ctx.fail(value, 'Use immediate: true and optional literal handlers only.');
  const list = options.get('handlers');
  if (list && !ts.isArrayLiteralExpression(list)) ctx.fail(list, 'Use a literal handlers array.');
  ctx.handlers = list ? list.elements.map(n => handler(ctx, n)) : [];
  ctx.unbind = name;
}

function local(ctx, node) {
  const { name, value } = declaration(ctx, node);
  if (method(value, 'querySelector') && identifier(value.expression.expression, 'root') &&
      value.arguments.length === 1 && ts.isStringLiteral(value.arguments[0]) &&
      /^#[A-Za-z][A-Za-z0-9_-]*$/.test(value.arguments[0].text)) {
    const id = value.arguments[0].text.slice(1);
    if ([...ctx.nodes.values()].includes(id)) ctx.fail(value, 'Use one local variable per static target.');
    ctx.nodes.set(name, id);
  } else if (arrow(value)) {
    ctx.listeners.set(name, block(ctx, value.body));
  } else {
    ctx.fail(value, 'Declare a root.querySelector("#id") or a zero-parameter synchronous listener arrow.');
  }
}

function eventCall(ctx, node, op) {
  if (!method(node, op) || node.arguments.length !== 2 || !ts.isStringLiteral(node.arguments[0]) ||
      node.arguments[0].text !== 'click' || !ts.isIdentifier(node.arguments[1])) {
    ctx.fail(node, `Use ${op}('click', namedListener) with no options.`);
  }
  const target = node.expression.expression.text;
  const listener = node.arguments[1].text;
  if (!ctx.nodes.has(target) || !ctx.listeners.has(listener)) ctx.fail(node, 'Declare the target and listener first.');
  return { id: ctx.nodes.get(target), listener };
}

function cleanup(ctx, node) {
  if (!ts.isReturnStatement(node) || !node.expression || !arrow(node.expression)) ctx.fail(node, 'Return a synchronous cleanup arrow.');
  const statements = [...node.expression.body.statements];
  // The written cleanup order is unbind(), then computed.dispose() in
  // reverse declaration order. Pop in declaration order to check it.
  for (const computed of ctx.computeds.values()) {
    const stmt = statements.pop();
    if (!stmt || !ts.isExpressionStatement(stmt) || !method(stmt.expression, 'dispose') ||
        !identifier(stmt.expression.expression.expression, computed.name) || stmt.expression.arguments.length) {
      ctx.fail(node, 'Cleanup must dispose every computed after unbind, in reverse declaration order.');
    }
  }
  const last = statements.pop();
  if (!last || !ts.isExpressionStatement(last) || !namedCall(last.expression, ctx.unbind) || last.expression.arguments.length) {
    ctx.fail(node, 'Cleanup must call the binding disposer before any computed disposals.');
  }
  const removed = statements.map(s => {
    if (!ts.isExpressionStatement(s)) ctx.fail(s, 'Cleanup may only remove the registered listeners.');
    return eventCall(ctx, s.expression, 'removeEventListener');
  });
  if (JSON.stringify(removed) !== JSON.stringify(ctx.events)) ctx.fail(node, 'Cleanup must remove each registered listener exactly once, in registration order.');
}

export function parseModule(source, filename = 'app.js') {
  const file = ts.createSourceFile(filename, source, ts.ScriptTarget.ES2020, true, ts.ScriptKind.JS);
  const fail = (node, message) => diagnostic(file, node, message);
  if (file.parseDiagnostics.length) {
    const d = file.parseDiagnostics[0];
    const { line, character } = file.getLineAndCharacterOfPosition(d.start || 0);
    throw new Error(`${filename}:${line + 1}:${character + 1}: ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`);
  }
  const ctx = { file, fail, imported: new Set(), names: new Set(['root', 'mount']), keys: new Set(),
    nodes: new Map(), listeners: new Map(), events: [], usesBatch: false, computeds: new Map(), derivedTargets: new Map(), derivation: null };
  const statements = [...file.statements];
  const mount = statements.pop();
  for (const node of statements) {
    if (!ts.isImportDeclaration(node)) fail(node, 'Only imports may precede the exported mount function.');
    importNames(ctx, node);
  }
  if (!mount || !ts.isFunctionDeclaration(mount) || !identifier(mount.name, 'mount') || mount.asteriskToken ||
      mount.modifiers?.length !== 1 || mount.modifiers[0].kind !== ts.SyntaxKind.ExportKeyword ||
      mount.typeParameters || mount.type || mount.parameters.length !== 1 ||
      !identifier(mount.parameters[0].name, 'root') || mount.parameters[0].initializer ||
      mount.parameters[0].type || mount.parameters[0].dotDotDotToken || mount.parameters[0].questionToken ||
      mount.parameters[0].modifiers?.length || !mount.body) fail(mount || file, 'Expected export function mount(root) { ... }.');
  const body = [...mount.body.statements];
  if (body.length < 3) fail(mount, 'Mount must declare state, bind and return cleanup.');
  stateDeclaration(ctx, body.shift());
  while (isComputedDeclaration(body[0])) computedDeclaration(ctx, body.shift(), body.shift());
  if (ctx.imported.has('computed') && !ctx.computeds.size) fail(mount, 'The computed import requires a supported static computed bridge before bindDom.');
  validateComputedGraph(ctx);
  binderDeclaration(ctx, body.shift());
  const dispose = body.pop();
  for (const node of body) {
    if (ts.isVariableStatement(node)) local(ctx, node);
    else if (ts.isExpressionStatement(node)) {
      const event = eventCall(ctx, node.expression, 'addEventListener');
      if (ctx.events.some(e => e.id === event.id && e.listener === event.listener)) fail(node, 'Repeated listener registration.');
      ctx.events.push(event);
    } else fail(node, 'Only target/listener declarations and click registration may follow binding.');
  }
  cleanup(ctx, dispose);
  return ctx;
}

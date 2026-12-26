import { state, bindDom, batch } from 'lume-js';
import { ariaAttr, classToggle, stringAttr } from 'lume-js/handlers';

export function mount(root) {
  const model = state({ message: 'Waiting', closed: false, warning: false, tip: null, attempts: 0 });
  const unbind = bindDom(root, model, { immediate: true, handlers: [ariaAttr('pressed'), classToggle('warning'), stringAttr('title')] });
  const retry = root.querySelector('#retry');
  const dismiss = root.querySelector('#dismiss');
  const same = root.querySelector('#same');
  const zero = root.querySelector('#zero');
  const nan = root.querySelector('#nan');
  const retryLoad = () => {
    model.attempts++;
    if (model.attempts < 3) {
      model.message = '<pending> & retry ' + model.attempts;
      model.warning = true;
      model.tip = 'Retry available';
    } else {
      model.message = 'Connected';
      model.warning = false;
      model.tip = null;
    }
    model.closed = false;
  };
  const closeNotice = () => {
    batch(() => {
      model.closed = !model.closed;
      model.message = null;
    });
  };
  const keep = () => {
    model.message = model.message;
    model.attempts = model.attempts;
  };
  const signedZero = () => {
    model.attempts = -0;
  };
  const unknownNumber = () => {
    model.attempts = NaN;
  };
  retry.addEventListener('click', retryLoad);
  dismiss.addEventListener('click', closeNotice);
  same.addEventListener('click', keep);
  zero.addEventListener('click', signedZero);
  nan.addEventListener('click', unknownNumber);
  return () => {
    retry.removeEventListener('click', retryLoad);
    dismiss.removeEventListener('click', closeNotice);
    same.removeEventListener('click', keep);
    zero.removeEventListener('click', signedZero);
    nan.removeEventListener('click', unknownNumber);
    unbind();
  };
}

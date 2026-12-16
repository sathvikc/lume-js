import { copyFile } from 'node:fs/promises';
import { state, effect } from 'lume-js';

const files = ['a.txt', 'b.txt', 'c.txt'];
const job = state({ done: 0 });

effect(() => {
  console.log(`Copied ${job.done} of ${files.length} files`);
});

for (const file of files) {
  await copyFile(file, `backup/${file}`);
  job.done++;
}

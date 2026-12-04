'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {execFileSync}=require('node:child_process');

test('reviewer capture resolves C11 rules inside an enclosing ES-module project',async()=>{
  const checkout=await fs.mkdtemp(path.join(os.tmpdir(),'c11-module-boundary-'));
  const utility=path.join(checkout,'local-evaluation');
  try {
    await fs.writeFile(path.join(checkout,'package.json'),'{"type":"module"}');
    await fs.mkdir(path.join(utility,'src'),{recursive:true});
    const source=path.resolve(__dirname,'..');
    for(const file of ['package.json','src/logic.js','src/adapter.cjs','src/evidence-inputs.js']){
      await fs.copyFile(path.join(source,file),path.join(utility,file));
    }
    const script=`
      const assert=require('node:assert/strict');
      const {Rubric}=require('./src/logic.js');
      assert.equal(Rubric.name,'C11-Rev2');
      const {capture,sha}=require('./src/adapter.cjs');
      const manifest={schema:2,rubric:Rubric.name,synthetic:true,round:1,references:[],rows:[]};
      const artifact=Buffer.from('generated test control');
      const freeze={buildSha256:sha(artifact)};
      assert.rejects(capture(null,artifact,{freeze,manifest:{...manifest,digest:sha(JSON.stringify(manifest))}},
        {synthetic:true}),/independent reference recordings/).catch(error=>{
          console.error(error);
          process.exitCode=1;
        });
    `;
    assert.equal(execFileSync(process.execPath,['--input-type=commonjs','--eval',script],
      {cwd:utility,encoding:'utf8',timeout:5000}),'');
  } finally {
    await fs.rm(checkout,{recursive:true,force:true});
  }
});

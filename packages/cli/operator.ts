import { readFileSync,writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connect } from '../db/index.ts'
import { administer,command } from '../core/operator.ts'

process.umask(0o077)
try {
  const [dir,input,owner]=process.argv.slice(2)
  const c=command.parse(JSON.parse(input))
  const store=connect(dir)
  try {
    const result=administer(store,c,c.action==='bootstrap'?'':readFileSync(owner,'utf8'))
    if('value' in result){
      const file=join(store.dir,result.id+'.grant')
      writeFileSync(file,result.value,{flag:'wx',mode:0o600})
      console.log(JSON.stringify({id:result.id,file}))
    }else console.log(JSON.stringify(result))
  }finally{ store.close() }
}catch{
  console.error('Operator command failed. Check directory, request, owner file and membership.')
  process.exitCode=1
}

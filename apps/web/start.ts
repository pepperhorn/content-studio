import { connect } from '../../packages/db/index.ts'
import { preview } from './server.ts'

process.umask(0o077)
const store = connect(process.argv[2])
const server = await preview(store)
server.listen(5222, '127.0.0.1', () => console.log('Studio at http://127.0.0.1:5222'))

import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { renderTokensCss } from '../src/css'

writeFileSync(resolve(__dirname, '../tokens.css'), renderTokensCss())

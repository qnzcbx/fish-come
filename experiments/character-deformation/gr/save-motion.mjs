import {pose,sample,duration,recipe,states} from './motion.mjs'
import {writeFileSync} from 'node:fs'
const data={poses:states.map((_,i)=>recipe(pose(i))),animation:Array.from({length:duration*24+1},(_,i)=>recipe(sample(i/24)))}
writeFileSync(new URL('../views/gr/motion.json',import.meta.url),JSON.stringify(data))

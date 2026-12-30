import {readFileSync} from 'node:fs'

export const noticeFiles=['LICENSE','NOTICE','THREE-LICENSE.txt','QR-LICENSE.txt','DRACO-LICENSE.txt']

export function noticeComment(){
  const notices=noticeFiles.map(name=>name+'\n'+readFileSync(new URL('../'+name,import.meta.url),'utf8').trimEnd())
  return '<!--\n'+notices.join('\n\n')+'\n-->'
}

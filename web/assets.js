import {mobile,progress,paint} from './device.js'
const files=__ASSETS__
const pathFor=file=>new URL(file[0],document.baseURI).href
async function modelBytes([file,size]){
 const response=await fetch(new URL(file,document.baseURI))
 if(!response.ok)throw new Error('模型下载失败 ('+response.status+')')
 if(!response.body)return response.arrayBuffer()
 const reader=response.body.getReader()
 const dest=new Uint8Array(size)
 let at=0
 try{
   for(;;){
    const {done,value}=await reader.read()
    if(done)break
    if(at+value.length>size)throw Error('模型尺寸与页面不符')
    dest.set(value,at);at+=value.length
    progress(4+at/size*48,'正在载入伦敦街景')
   }
 }finally{reader.releaseLock()}
 if(at!==size||new DataView(dest.buffer).getUint32(0,true)!==0x46546c67)throw Error('模型下载不完整')
 return dest.buffer
}
export async function getAssets(){
 progress(4,'正在连接泰晤士河两岸')
 const images={...files.images,...(mobile?files.reduced:{})}
 const textures=Object.fromEntries(Object.entries(images).map(([k,file])=>[k,pathFor(file)]))
 const model=await modelBytes(files.model)
 progress(53,'正在解码桥梁与建筑')
 await paint()
 return {textures,model}
}
export function firstFrame(){
 progress(100,'伦敦已就绪')
}


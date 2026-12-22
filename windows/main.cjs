'use strict'
const {app,BrowserWindow,Menu,ipcMain,session}=require('electron')
// Select the high-performance adapter before Chromium initializes the GPU
// process. Keep the driver workaround switch as well as the Chromium switch.
app.commandLine.appendSwitch('force_high_performance_gpu')
app.commandLine.appendSwitch('force-high-performance-gpu')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const audit=process.env.WESTMINSTER_QA==='bench'
const {protocol,net}=require('electron')
protocol.registerSchemesAsPrivileged([{scheme:'westminster',privileges:{standard:true,secure:true,supportFetchAPI:true,stream:true}}])
const entry='westminster://walk/index.html'
app.setAppUserModelId('Westminster.LondonWalk')
if(audit)app.setPath('userData',path.join(app.getPath('temp'),'Westminster-Test-'+process.pid))
let game
const toggle=()=>{if(game&&!game.isDestroyed())game.setFullScreen(!game.isFullScreen())}
app.whenReady().then(()=>{
 Menu.setApplicationMenu(null)
 protocol.handle('westminster',req=>{
   const {host,pathname}=new URL(req.url)
   if(host!=='walk'||!/^\/(index\.html|credits\.txt|assets\/[a-zA-Z0-9._-]+)$/.test(pathname))return new Response(null,{status:404})
   return net.fetch(pathToFileURL(path.join(__dirname,'game',pathname.slice(1))).href)
 })
 session.defaultSession.setPermissionRequestHandler((wc,name,cb)=>cb(wc===game?.webContents&&['pointerLock','fullscreen'].includes(name)))
 session.defaultSession.setPermissionCheckHandler((wc,name)=>wc===game?.webContents&&['pointerLock','fullscreen'].includes(name))
 session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},(_,cb)=>cb({cancel:true}))
 const w=game=new BrowserWindow({width:1440,height:900,useContentSize:true,
   backgroundColor:'#0c1a29',title:'重返西敏桥',show:false,fullscreen:true,minWidth:800,minHeight:540,
   icon:path.join(__dirname,'Westminster.ico'),autoHideMenuBar:true,
   webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,
     backgroundThrottling:true,preload:path.join(__dirname,'bridge.cjs')}})
 w.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 w.webContents.on('will-navigate',e=>e.preventDefault())
 ipcMain.on('westminster:fullscreen',e=>{if(e.sender===w.webContents)toggle()})
 w.on('closed',()=>{game=null})
 if(audit)w.webContents.setAudioMuted(true)
 w.once('ready-to-show',()=>w.show())
 w.loadURL(entry+(audit?'#inspect':'')).catch(err=>{console.error(err);app.quit()})
})
app.on('window-all-closed',()=>app.quit())

using System;
using System.IO;
using System.Diagnostics;
using System.Reflection;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Windows.Forms;
using System.Threading;
[assembly: AssemblyTitle("重返西敏桥")]
[assembly: AssemblyProduct("Westminster Riverside")]
[assembly: AssemblyVersion("3.0.0.0")]
class Walk {
 static string Digest(Stream data) {
  using(var hash=SHA256.Create())return BitConverter.ToString(hash.ComputeHash(data)).Replace("-","");
 }
 static bool Valid(string dir) {
  if(!Directory.Exists(dir))return false;
  using(var lines=new StreamReader(Assembly.GetExecutingAssembly().GetManifestResourceStream("Files"))) {
   string line;
   while((line=lines.ReadLine())!=null){
    var file=Path.Combine(dir,line.Substring(65));
    if(!File.Exists(file))return false;
    using(var s=File.OpenRead(file))if(Digest(s)!=line.Substring(0,64))return false;
   }
  }
  return true;
 }
 [STAThread] static void Main() {
  Application.EnableVisualStyles();
  try {
   string home=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"WestminsterRiverside");
   string id="__ZIP_SHA256__";
   string dir=Path.Combine(home,id.Substring(0,16));
   using(var gate=new Mutex(false,"Local\\WestminsterRiverside"+id)){
    try{if(!gate.WaitOne(30000))throw new Exception("请稍后重试。");}catch(AbandonedMutexException){}
    try{
     if(!Valid(dir)){
      using(var box=new Form()){
       box.Text="重返西敏桥";box.StartPosition=FormStartPosition.CenterScreen;
       box.FormBorderStyle=FormBorderStyle.FixedDialog;box.ControlBox=false;
       box.ClientSize=new System.Drawing.Size(385,94);
       var label=new Label(){Text="首次启动，正在准备离线游戏文件…",Left=20,Top=20,Width=350};
       var bar=new ProgressBar(){Left=20,Top=52,Width=345,Height=16};
       box.Controls.Add(label);box.Controls.Add(bar);box.Show();box.Refresh();
       string temp=Path.Combine(home,Guid.NewGuid().ToString("N"));
       Directory.CreateDirectory(temp);
       using(var input=Assembly.GetExecutingAssembly().GetManifestResourceStream("Game")){
        if(Digest(input)!=id)throw new InvalidDataException("游戏文件不完整，请重新复制 EXE。");
        input.Position=0;
        using(var archive=new ZipArchive(input,ZipArchiveMode.Read)){
         long total=0;
         foreach(var entry in archive.Entries)total+=entry.Length;
         long done=0;
         foreach(var entry in archive.Entries){
          string file=Path.GetFullPath(Path.Combine(temp,entry.FullName));
          if(!file.StartsWith(temp+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))throw new InvalidDataException();
          Directory.CreateDirectory(Path.GetDirectoryName(file));
          if(entry.Name.Length==0)continue;
          using(var source=entry.Open())using(var dest=new FileStream(file,FileMode.CreateNew))source.CopyTo(dest);
          done+=entry.Length;bar.Value=(int)(done*100/total);Application.DoEvents();
         }
        }
       }
       if(!Valid(temp))throw new InvalidDataException("离线文件校验失败。");
       if(Directory.Exists(dir))Directory.Move(dir,dir+"-backup-"+Guid.NewGuid().ToString("N"));
       Directory.Move(temp,dir);box.Close();
      }
     }
     string root=Path.Combine(dir,"offline5");
     Process.Start(new ProcessStartInfo(Path.Combine(root,"Westminster.exe")){WorkingDirectory=root,UseShellExecute=false});
    }finally{gate.ReleaseMutex();}
   }
  }catch(Exception e){MessageBox.Show("启动失败。请确认本机有足够的可用空间。\n"+e.Message,"重返西敏桥",MessageBoxButtons.OK,MessageBoxIcon.Error);}
 }
}

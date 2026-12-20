using System; using System.Collections.Generic; using System.Diagnostics; using System.Runtime.InteropServices; using System.Threading;
public static class KH {
 delegate IntPtr Proc(int n, IntPtr w, IntPtr l);
 [StructLayout(LayoutKind.Sequential)] struct MSG { public IntPtr h; public uint m; public IntPtr w; public IntPtr l; public uint t; public int x; public int y; }
 [DllImport("user32.dll",SetLastError=true)] static extern IntPtr SetWindowsHookEx(int id, Proc p, IntPtr mod, uint tid);
 [DllImport("user32.dll")] static extern IntPtr CallNextHookEx(IntPtr h, int n, IntPtr w, IntPtr l);
 [DllImport("user32.dll")] static extern int GetMessage(out MSG m, IntPtr h, uint a, uint b);
 [DllImport("user32.dll")] static extern bool TranslateMessage(ref MSG m);
 [DllImport("user32.dll")] static extern IntPtr DispatchMessage(ref MSG m);
 [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode)] static extern IntPtr GetModuleHandle(string n);
 static Proc proc; static IntPtr hook;
 static HashSet<int> keys=new HashSet<int>(); static HashSet<int> down=new HashSet<int>(); static HashSet<int> swallowed=new HashSet<int>();
 public static volatile bool Active; public static volatile bool Ready;
 static bool IsMod(int v){ return (v>=0xA0&&v<=0xA5)||v==0x5B||v==0x5C||(v>=0x10&&v<=0x12); }
 static IntPtr Cb(int n, IntPtr w, IntPtr l){
  try{
   if(n>=0){
    int vk=Marshal.ReadInt32(l); int fl=Marshal.ReadInt32(l,8); int msg=(int)w;
    long ex=Marshal.ReadIntPtr(l,16).ToInt64(); bool mine=((fl&0x10)!=0 && ex==0x564F5841L);
    if(!mine && keys.Contains(vk)){
     bool dn=(msg==0x100||msg==0x104); bool up=(msg==0x101||msg==0x105); bool swallow=false;
     if(dn){ down.Add(vk); if(!IsMod(vk)){ bool others=true; foreach(int k in keys){ if(k!=vk && !down.Contains(k)) others=false; } if(others){ swallowed.Add(vk); swallow=true; } } }
     else if(up){ down.Remove(vk); if(swallowed.Remove(vk)) swallow=true; }
     bool all=true; foreach(int k in keys){ if(!down.Contains(k)) all=false; }
     if (Active != all) {
       Active=all;
       if (all) Interlocked.CompareExchange(ref target,GetForegroundWindow(),IntPtr.Zero);
       Console.WriteLine(all ? "down" : "up");
     }
     if(swallow) return (IntPtr)1;
    }
   }
  }catch(Exception){}
  return CallNextHookEx(hook,n,w,l);
 }
 public static void Start(int[] ks){
  foreach(int k in ks) keys.Add(k);
  Thread t=new Thread(delegate(){
   proc=Cb; hook=SetWindowsHookEx(13,proc,GetModuleHandle(Process.GetCurrentProcess().MainModule.ModuleName),0); Ready=(hook!=IntPtr.Zero);
   MSG m; while(GetMessage(out m,IntPtr.Zero,0,0)>0){ TranslateMessage(ref m); DispatchMessage(ref m); }
  });
  t.IsBackground=true; t.Start();
 }
 [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
 static IntPtr target;
 // Only the preconfigured talk key emits events. Refuse cross-window pastes.
 public static int Main(string[] args) {
  if (args.Length<1 || args.Length>3) return 1;
  Start(Array.ConvertAll(args, int.Parse));
  for (int i=0; i<50 && !Ready; i++) Thread.Sleep(20);
  if (!Ready) return 2;
  Console.WriteLine("ready");
  string cmd;
  while ((cmd=Console.ReadLine())!=null) {
   if (cmd=="reset") { Interlocked.Exchange(ref target,IntPtr.Zero); continue; }
   if (cmd!="paste" && cmd!="copy") continue;
   if (target==IntPtr.Zero || target!=GetForegroundWindow()) {
    Console.WriteLine("changed");
    continue;
   }
   UIntPtr mark=new UIntPtr(0x564F5841u);
   byte key=(byte)(cmd=="paste" ? 0x56 : 0x43);
   keybd_event(0x11,0,0,mark);
   keybd_event(key,0,0,mark);
   keybd_event(key,0,2,mark);
   keybd_event(0x11,0,2,mark);
   Console.WriteLine("ok");
  }
  return 0;
 }
}

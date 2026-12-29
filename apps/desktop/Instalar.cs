// Instalador de ONE: un solo archivo. Copia el programa, deja el icono en el escritorio y lo abre.
// Solo para la persona que lo ejecuta: no pide permisos de administración.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Instalador de ONE")]
[assembly: AssemblyProduct("ONE ECOSYSTEM (versión de prueba)")]
[assembly: AssemblyVersion("0.1.0.0")]

static class Installer {
  const string Key = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\ONE-ECOSYSTEM";
  // `--prueba CARPETA` lo hace todo dentro de esa carpeta, sin tocar el escritorio ni el registro.
  static string test;
  static string Folder(Environment.SpecialFolder real, string name) {
    if (test == null) return Environment.GetFolderPath(real);
    return Directory.CreateDirectory(Path.Combine(test, name)).FullName;
  }
  static string Target { get { return Path.Combine(Folder(Environment.SpecialFolder.LocalApplicationData, "local"), "Programs\\ONE"); } }
  static string Desktop { get { return Path.Combine(Folder(Environment.SpecialFolder.DesktopDirectory, "escritorio"), "ONE.lnk"); } }
  static string Start { get { return Path.Combine(Folder(Environment.SpecialFolder.Programs, "inicio"), "ONE.lnk"); } }
  static string Port { get { return Environment.GetEnvironmentVariable("ONE_PUERTO") ?? "4870"; } }

  [STAThread]
  static int Main(string[] args) {
    Application.EnableVisualStyles();
    int at = Array.IndexOf(args, "--prueba");
    if (at >= 0) test = Path.GetFullPath(args[at + 1]);
    if (Array.IndexOf(args, "--quitar") >= 0) return Remove(args);
    if (test != null) { Install(); return 0; }

    var window = new Form {
      Text = "ONE", Width = 420, Height = 150, FormBorderStyle = FormBorderStyle.FixedDialog,
      MaximizeBox = false, MinimizeBox = false, StartPosition = FormStartPosition.CenterScreen,
      Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath), Font = new Font("Segoe UI", 10)
    };
    window.Controls.Add(new ProgressBar { Style = ProgressBarStyle.Marquee, Left = 20, Top = 60, Width = 364, Height = 18 });
    window.Controls.Add(new Label { Text = "Poniendo ONE en tu escritorio…", Left = 18, Top = 24, Width = 364, Height = 26 });
    bool done = false;
    Exception problem = null;
    window.FormClosing += delegate(object sender, FormClosingEventArgs e) { if (!done) e.Cancel = true; };
    window.Shown += delegate {
      new Thread(delegate() {
        try { Install(); } catch (Exception error) { problem = error; }
        window.BeginInvoke((MethodInvoker)delegate { done = true; window.Close(); });
      }) { IsBackground = true }.Start();
    };
    Application.Run(window);
    if (problem != null) {
      MessageBox.Show("No se ha podido instalar ONE. Cierra ONE si está abierto y vuelve a probar.\n\n" + problem.Message, "ONE", MessageBoxButtons.OK, MessageBoxIcon.Error);
      return 1;
    }
    Process.Start(Path.Combine(Target, "ONE.exe"));
    return 0;
  }

  static void Install() {
    string target = Target, fresh = target + ".nuevo", old = target + ".anterior";
    Clean(fresh);
    Directory.CreateDirectory(fresh);
    using (var data = Assembly.GetExecutingAssembly().GetManifestResourceStream("programa.zip"))
    using (var zip = new ZipArchive(data, ZipArchiveMode.Read))
      zip.ExtractToDirectory(fresh);
    Close();
    Clean(old);
    if (Directory.Exists(target)) Retry(delegate { Directory.Move(target, old); });
    try { Retry(delegate { Directory.Move(fresh, target); }); }
    catch (Exception) {
      if (Directory.Exists(old) && !Directory.Exists(target)) Directory.Move(old, target);
      throw;
    }
    try { Clean(old); } catch (IOException) { } catch (UnauthorizedAccessException) { }
    Shortcut(Desktop);
    Shortcut(Start);
    if (test != null) return;
    using (var key = Registry.CurrentUser.CreateSubKey(Key)) {
      key.SetValue("DisplayName", "ONE (versión de prueba)");
      key.SetValue("DisplayIcon", Path.Combine(target, "ONE.exe"));
      key.SetValue("DisplayVersion", "0.1.0");
      key.SetValue("InstallLocation", target);
      key.SetValue("UninstallString", "\"" + Path.Combine(target, "ONE.exe") + "\" --desinstalar");
      key.SetValue("NoModify", 1, RegistryValueKind.DWord);
      key.SetValue("NoRepair", 1, RegistryValueKind.DWord);
    }
  }

  static void Shortcut(string path) {
    dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
    dynamic link = shell.CreateShortcut(path);
    link.TargetPath = Path.Combine(Target, "ONE.exe");
    link.WorkingDirectory = Target;
    link.Description = "ONE";
    link.Save();
  }

  /// <summary>Pide a ONE que se cierre guardando. Si no responde, cierra solo los procesos de su carpeta.</summary>
  static void Close() {
    EventWaitHandle quit;
    if (EventWaitHandle.TryOpenExisting("ONE-salir-" + Port, out quit)) { quit.Set(); quit.Dispose(); }
    string home = Target.TrimEnd('\\') + "\\";
    for (int i = 0; i < 80 && Running(home, false); i++) Thread.Sleep(250);
    Running(home, true);
  }
  static bool Running(string home, bool kill) {
    bool any = false;
    foreach (var name in new[] { "ONE", "node" })
      foreach (var process in Process.GetProcessesByName(name)) {
        try {
          if (!process.MainModule.FileName.StartsWith(home, StringComparison.OrdinalIgnoreCase)) continue;
          any = true;
          if (kill) { process.Kill(); process.WaitForExit(5000); }
        } catch (System.ComponentModel.Win32Exception) { } catch (InvalidOperationException) { }
      }
    return any;
  }
  static void Retry(MethodInvoker work) {
    for (int i = 0; ; i++) {
      try { work(); return; }
      catch (IOException) { if (i >= 20) throw; }
      catch (UnauthorizedAccessException) { if (i >= 20) throw; }
      Thread.Sleep(250);
    }
  }
  static void Clean(string folder) { if (Directory.Exists(folder)) Retry(delegate { Directory.Delete(folder, true); }); }

  /// <summary>Quita el programa y los iconos. Los datos de la persona no se tocan nunca.</summary>
  static int Remove(string[] args) {
    string self = Application.ExecutablePath;
    if (self.StartsWith(Target + "\\", StringComparison.OrdinalIgnoreCase)) {
      // Un programa no puede borrarse a sí mismo: sigue desde la carpeta temporal.
      string copy = Path.Combine(Path.GetTempPath(), "quitar-one-" + Guid.NewGuid().ToString("N") + ".exe");
      File.Copy(self, copy);
      var info = new ProcessStartInfo(copy, "--quitar" + (test == null ? "" : " --prueba \"" + test + "\"")) { UseShellExecute = false, WorkingDirectory = Path.GetTempPath() };
      Process.Start(info);
      return 0;
    }
    try {
      Close();
      Clean(Target);
      File.Delete(Desktop);
      File.Delete(Start);
      if (test == null) {
        Registry.CurrentUser.DeleteSubKeyTree(Key, false);
        MessageBox.Show("ONE se ha quitado. Tus datos siguen guardados.", "ONE");
      }
      return 0;
    } catch (Exception error) {
      if (test == null) MessageBox.Show("No se ha podido quitar del todo: " + error.Message, "ONE");
      return 1;
    }
  }
}

// Lanzador de ONE para Windows: arranca el programa sin ventanas negras y lo muestra como una aplicación.
// Se compila con el compilador que ya trae Windows (C# 5), sin instalar nada.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("ONE")]
[assembly: AssemblyProduct("ONE ECOSYSTEM (versión de prueba)")]
[assembly: AssemblyVersion("0.1.0.0")]

static class Launcher {
  // Solo se cambian al probar, para no tocar el programa ni los datos reales.
  static readonly string Port = Environment.GetEnvironmentVariable("ONE_PUERTO") ?? "4870";
  static readonly string Home = AppDomain.CurrentDomain.BaseDirectory;
  static readonly string Data = Environment.GetEnvironmentVariable("ONE_DATOS")
    ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ONE");
  static readonly string Origin = "http://127.0.0.1:" + Port;
  static Process server;
  static bool leaving;

  [STAThread]
  static int Main(string[] args) {
    Application.EnableVisualStyles();
    if (Array.IndexOf(args, "--desinstalar") >= 0) return Uninstall();
    bool first;
    using (var only = new Mutex(true, "ONE-abierto-" + Port, out first)) {
      if (!first) {
        // Puede estar todavía arrancando: se espera antes de mostrarlo.
        if (Wait(null)) Show();
        return 0;
      }
      using (var quit = new EventWaitHandle(false, EventResetMode.AutoReset, "ONE-salir-" + Port))
        return Run(quit, Array.IndexOf(args, "--sin-ventana") >= 0);
    }
  }

  static int Run(EventWaitHandle quit, bool quiet) {
    var info = new ProcessStartInfo(Path.Combine(Home, "node.exe"), "\"" + Path.Combine(Home, "app\\server\\main.mjs") + "\" --escritorio --ventana --demo");
    info.UseShellExecute = false;
    info.CreateNoWindow = true;
    info.RedirectStandardInput = true;
    info.WorkingDirectory = Home;
    info.EnvironmentVariables["DATA_DIR"] = Data;
    info.EnvironmentVariables["PORT"] = Port;
    info.EnvironmentVariables["HOST"] = "127.0.0.1";
    info.EnvironmentVariables["NODE_ENV"] = "development";
    info.EnvironmentVariables["PUBLIC_ORIGIN"] = Origin;
    info.EnvironmentVariables["LOG_LEVEL"] = "error";
    server = Process.Start(info);

    var menu = new ContextMenuStrip();
    menu.Items.Add("Abrir ONE", null, delegate { Show(); });
    menu.Items.Add("Salir", null, delegate { Application.Exit(); });
    using (var tray = new NotifyIcon()) {
      tray.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
      tray.Text = "ONE";
      tray.ContextMenuStrip = menu;
      tray.DoubleClick += delegate { Show(); };
      tray.Visible = true;
      var context = new SynchronizationContextHolder();
      new Thread(delegate() {
        // Si otro programa ocupa el puerto, el nuestro se cierra enseguida: no se le entrega la llave.
        bool ready = Wait(server);
        if (ready) { Thread.Sleep(1500); ready = !server.HasExited; }
        if (ready) { if (!quiet) Show(); }
        else if (!leaving) context.Post(delegate {
          MessageBox.Show("ONE no ha podido arrancar. Cierra otros programas que usen el puerto " + Port + " y vuelve a probar.", "ONE");
          Application.Exit();
        });
      }) { IsBackground = true }.Start();
      new Thread(delegate() { quit.WaitOne(); context.Post(delegate { Application.Exit(); }); }) { IsBackground = true }.Start();
      Application.Run();
      leaving = true;
      tray.Visible = false;
    }
    // Cerrar la entrada le pide que termine lo que esté guardando. Solo si no responde, se corta.
    try { server.StandardInput.Close(); } catch (IOException) { }
    if (!server.WaitForExit(15000)) server.Kill();
    return 0;
  }

  static bool Wait(Process running) {
    for (int i = 0; i < 240; i++) {
      if (leaving || (running != null && running.HasExited)) return false;
      try {
        var request = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + Port + "/health/live");
        request.Timeout = 1000;
        request.Proxy = null;
        using (var response = (HttpWebResponse)request.GetResponse())
          if (response.StatusCode == HttpStatusCode.OK) return true;
      } catch (WebException) { }
      Thread.Sleep(250);
    }
    return false;
  }

  /// <summary>Con Edge, en una ventana sin barra de direcciones; si no está, en el navegador de siempre.</summary>
  static void Show() {
    // Solo en el ordenador del propietario hay una llave de un solo uso para entrar sin contraseña.
    string page = Origin + "/app";
    try { page += "#/propietario/" + File.ReadAllText(Path.Combine(Data, "entrada-propietario.txt")).Trim(); }
    catch (IOException) { }
    catch (UnauthorizedAccessException) { }
    var edge = Registry.GetValue(@"HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe", "", null) as string;
    try {
      if (edge != null && File.Exists(edge)) Process.Start(edge, "--app=" + page);
      else Process.Start(page);
    } catch (Exception) {
      MessageBox.Show("Abre esta dirección en tu navegador: " + Origin + "/app", "ONE");
    }
  }

  static int Uninstall() {
    var answer = MessageBox.Show("¿Quitar ONE de este ordenador?\n\nTus datos no se borran: se quedan en " + Data + ".", "Quitar ONE", MessageBoxButtons.YesNo, MessageBoxIcon.Question);
    if (answer != DialogResult.Yes) return 1;
    Process.Start(new ProcessStartInfo(Path.Combine(Home, "Quitar.exe"), "--quitar") { UseShellExecute = false });
    return 0;
  }
}

/// <summary>Lleva una tarea al hilo de la bandeja.</summary>
class SynchronizationContextHolder {
  readonly Control control = new Control();
  public SynchronizationContextHolder() { var handle = control.Handle; }
  public void Post(MethodInvoker work) { control.BeginInvoke(work); }
}

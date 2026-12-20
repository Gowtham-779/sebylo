using System;
using System.Collections.Generic;
using System.Drawing;
using System.Diagnostics;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Threading;
using System.Text.RegularExpressions;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("Sebylo")]
[assembly: AssemblyDescription("Offline HEIC, JPG, JPEG, PNG and WebP image converter")]
[assembly: AssemblyCompany("Sebylo")]
[assembly: AssemblyProduct("Sebylo")]
[assembly: AssemblyVersion("2.3.10.0")]
[assembly: AssemblyFileVersion("2.3.10.0")]

static class Program
{
    [STAThread]
    static void Main(string[] args)
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        bool firstInstance;
        using (var mutex = new Mutex(true, @"Local\HEICConverterDesktop", out firstInstance))
        {
            if (!firstInstance)
            {
                MessageBox.Show("Sebylo is already running.", "Sebylo", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            Application.Run(new ConverterWindow(args));
            mutex.ReleaseMutex();
        }
    }
}

sealed class ConverterWindow : Form
{
    const string AppAddress = "https://heic-converter.local/index.html?v=2.3.10";
    readonly WebView2 browser;
    readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 4 * 1024 * 1024 };
    readonly string testImage;
    readonly string testOutput;
    string chosenFolder;
    string pendingPath;
    string temporaryPath;
    bool batchSave;
    bool busy;
    int unsavedCount;
    bool overwriteAllowed;
#if RELEASE_QA
    readonly string qaFixtures;
    bool qaConfirm = true;
    bool qaCancelFile;
    bool qaCancelFolder;
#endif
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool MoveFileEx(string existingFile, string newFile, int flags);
    [DllImport("user32.dll")]
    static extern uint GetDpiForWindow(IntPtr window);
    [DllImport("dwmapi.dll")]
    static extern int DwmSetWindowAttribute(IntPtr window, int attribute, ref int value, int size);
    FileStream pendingStream;
    ZipArchive zipArchive;
    Stream zipEntryStream;
    readonly HashSet<string> savedPaths = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

    public ConverterWindow(string[] args)
    {
        Text = "Sebylo";
        AutoScaleDimensions = new SizeF(96F, 96F);
        AutoScaleMode = AutoScaleMode.Dpi;
        ClientSize = new Size(1180, 760);
        MinimumSize = new Size(680, 520);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(237, 240, 246);
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
#if RELEASE_QA
        if (args.Length == 3 && args[0] == "--release-test")
        {
            qaFixtures = Path.GetFullPath(args[1]);
            testOutput = Path.GetFullPath(args[2]);
            Opacity = 0;
            ShowInTaskbar = false;
        }
#endif
        if (args.Length == 3 && args[0] == "--self-test")
        {
            testImage = args[1];
            testOutput = args[2];
            Opacity = 0;
            ShowInTaskbar = false;
        }
        browser = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = BackColor };
        Controls.Add(browser);
        Shown += async (sender, eventArgs) =>
        {
            Rectangle workArea = Screen.FromControl(this).WorkingArea;
            double dpiScale = GetDpiForWindow(Handle) / 96.0;
            Size preferred = SizeFromClientSize(new Size((int)Math.Round(1180 * dpiScale), (int)Math.Round(760 * dpiScale)));
            Size = new Size(Math.Min(preferred.Width, workArea.Width), Math.Min(preferred.Height, workArea.Height));
            Location = new Point(workArea.Left + (workArea.Width - Width) / 2, workArea.Top + (workArea.Height - Height) / 2);
            await InitializeBrowser();
        };
        FormClosing += (sender, e) =>
        {
            if (testOutput == null && e.CloseReason == CloseReason.UserClosing && (busy || unsavedCount > 0))
            {
                string message = busy ? "Conversion or saving is still in progress. Close the app?" : "You have " + unsavedCount + " converted image(s) that have not been saved. Close and discard these results?";
                e.Cancel = MessageBox.Show(message, Text, MessageBoxButtons.YesNo, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) != DialogResult.Yes;
            }
        };
        FormClosed += (sender, eventArgs) => AbortFile();
    }

    async Task InitializeBrowser()
    {
        try
        {
            // Reuse the existing browser profile and origin so upgrades retain saved preferences.
            string localData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string oldProfile = Path.Combine(localData, "HEIC Converter", "BrowserData");
            string profile = testOutput == null
                ? (Directory.Exists(oldProfile) ? oldProfile : Path.Combine(localData, "Sebylo", "BrowserData"))
                : Path.Combine(testOutput, "BrowserData");
            var environment = await CoreWebView2Environment.CreateAsync(null, profile);
            await browser.EnsureCoreWebView2Async(environment);
            var view = browser.CoreWebView2;
            browser.ZoomFactor = 1.0;
            view.Settings.IsZoomControlEnabled = false;
            view.Settings.AreDevToolsEnabled = false;
            view.Settings.AreHostObjectsAllowed = false;
            view.Settings.AreDefaultContextMenusEnabled = false;
            view.Settings.IsStatusBarEnabled = false;
            view.Settings.AreBrowserAcceleratorKeysEnabled = false;
            view.SetVirtualHostNameToFolderMapping("heic-converter.local", AppDomain.CurrentDomain.BaseDirectory, CoreWebView2HostResourceAccessKind.DenyCors);
            view.NavigationStarting += (sender, e) => { if (!String.Equals(e.Uri, AppAddress, StringComparison.OrdinalIgnoreCase)) e.Cancel = true; };
            view.NewWindowRequested += (sender, e) => { e.Handled = true; };
            view.WebMessageReceived += ReceiveMessage;
#if RELEASE_QA
            if (qaFixtures != null) view.NavigationCompleted += async (sender, e) => await RunReleaseTest(e.IsSuccess);
            else
#endif
            if (testImage != null) view.NavigationCompleted += async (sender, e) => await RunSelfTest(e.IsSuccess);
            view.Navigate(AppAddress);
        }
        catch (Exception error)
        {
            if (testOutput != null) { File.WriteAllText(Path.Combine(testOutput, "result.txt"), "FAIL: " + error); Close(); return; }
            MessageBox.Show("Sebylo could not initialize. Make sure Microsoft Edge WebView2 Runtime is installed.\r\n\r\n" + error.Message, Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
    }

    void ReceiveMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (!String.Equals(e.Source, AppAddress, StringComparison.OrdinalIgnoreCase)) return;
        Dictionary<string, object> request = null;
        string action = null;
        try
        {
            request = json.Deserialize<Dictionary<string, object>>(e.WebMessageAsJson);
            action = (string)request["action"];
            var response = new Dictionary<string, object> { { "id", request["id"] }, { "ok", true } };
            switch (action)
            {
                case "chooseFolder":
                    string selectedFolder = null;
#if RELEASE_QA
                    if (qaFixtures != null && qaCancelFolder) { qaCancelFolder = false; selectedFolder = null; }
                    else
#endif
                    if (testOutput != null) selectedFolder = testOutput;
                    else using (var picker = new FolderBrowserDialog { Description = "Choose a folder for converted images", ShowNewFolderButton = true, SelectedPath = chosenFolder ?? "" })
                    {
                        if (picker.ShowDialog(this) == DialogResult.OK) selectedFolder = picker.SelectedPath;
                    }
                    if (selectedFolder != null) chosenFolder = selectedFolder;
                    response["selected"] = selectedFolder != null;
                    response["name"] = selectedFolder == null ? "" : new DirectoryInfo(selectedFolder).Name;
                    response["path"] = selectedFolder ?? "";
                    break;
                case "restoreFolder":
                    string restored = (string)request["path"];
                    if (!String.IsNullOrWhiteSpace(restored) && Directory.Exists(restored)) chosenFolder = restored;
                    response["selected"] = chosenFolder != null;
                    response["name"] = chosenFolder == null ? "" : new DirectoryInfo(chosenFolder).Name;
                    response["path"] = chosenFolder ?? "";
                    break;
                case "openFolder":
                    if (chosenFolder == null || !Directory.Exists(chosenFolder)) throw new IOException("Choose an existing output folder first.");
                    Process.Start(new ProcessStartInfo { FileName = chosenFolder, UseShellExecute = true });
                    break;
                case "setTheme":
                    int dark = (bool)request["dark"] ? 1 : 0;
                    try
                    {
                        if (DwmSetWindowAttribute(Handle, 20, ref dark, sizeof(int)) != 0) DwmSetWindowAttribute(Handle, 19, ref dark, sizeof(int));
                        int caption = request.ContainsKey("caption") ? Convert.ToInt32(request["caption"]) : (dark == 1 ? 0x372420 : 0xF8EDE7);
                        int textColor = dark == 1 ? 0xFCF3F7 : 0x2B2124;
                        int corner = 2;
                        DwmSetWindowAttribute(Handle, 35, ref caption, sizeof(int));
                        DwmSetWindowAttribute(Handle, 36, ref textColor, sizeof(int));
                        DwmSetWindowAttribute(Handle, 33, ref corner, sizeof(int));
                    }
                    catch (DllNotFoundException) {} catch (EntryPointNotFoundException) {}
                    break;
                case "setBusy":
                    busy = (bool)request["busy"];
                    unsavedCount = request.ContainsKey("unsaved") ? Math.Max(0, Convert.ToInt32(request["unsaved"])) : 0;
                    break;
                case "confirmDiscard":
                    int count = Math.Max(1, Convert.ToInt32(request["count"]));
#if RELEASE_QA
                    if (qaFixtures != null) response["confirmed"] = qaConfirm;
                    else
#endif
                    if (testOutput != null) response["confirmed"] = true;
                    else response["confirmed"] = MessageBox.Show("Discard " + count + " unsaved converted image(s)? The original files will remain on your computer.", Text, MessageBoxButtons.YesNo, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) == DialogResult.Yes;
                    break;
                case "beginFile":
                    response["selected"] = BeginFile((string)request["name"], (bool)request["batch"]);
                    break;
                case "writeChunk":
                    if (pendingStream == null) throw new InvalidOperationException("No file is open.");
                    byte[] bytes = Convert.FromBase64String((string)request["data"]);
                    if (zipArchive != null && zipEntryStream == null) throw new InvalidOperationException("No ZIP entry is open.");
                    (zipEntryStream ?? pendingStream).Write(bytes, 0, bytes.Length);
                    break;
                case "beginZip":
                    bool zipSelected = BeginFile((string)request["name"], false);
                    if (zipSelected) zipArchive = new ZipArchive(pendingStream, ZipArchiveMode.Create, true);
                    response["selected"] = zipSelected;
                    break;
                case "beginZipEntry":
                    if (zipArchive == null || zipEntryStream != null) throw new InvalidOperationException("The ZIP is not ready for a new entry.");
                    string entryName = (string)request["name"];
                    if (String.IsNullOrWhiteSpace(entryName) || Path.GetFileName(entryName) != entryName) throw new IOException("Invalid ZIP entry name.");
                    zipEntryStream = zipArchive.CreateEntry(entryName, CompressionLevel.NoCompression).Open();
                    if (request.ContainsKey("path"))
                    {
                        string sourcePath = (string)request["path"];
                        if (!savedPaths.Contains(sourcePath)) throw new IOException("The image was not saved by this session.");
                        using (var source = File.OpenRead(sourcePath)) source.CopyTo(zipEntryStream);
                        zipEntryStream.Dispose();
                        zipEntryStream = null;
                    }
                    break;
                case "finishZipEntry":
                    if (zipEntryStream == null) throw new InvalidOperationException("No ZIP entry is open.");
                    zipEntryStream.Dispose();
                    zipEntryStream = null;
                    break;
                case "finishZip":
                    if (zipArchive == null || zipEntryStream != null) throw new InvalidOperationException("The ZIP is incomplete.");
                    zipArchive.Dispose();
                    zipArchive = null;
                    string zipPath = FinishFile();
                    response["path"] = zipPath;
                    response["name"] = Path.GetFileName(zipPath);
                    break;
                case "finishFile":
                    string savedPath = FinishFile();
                    response["path"] = savedPath;
                    response["name"] = Path.GetFileName(savedPath);
                    break;
                case "abortFile":
                    AbortFile();
                    break;
#if RELEASE_QA
                case "qaFixture":
                    if (qaFixtures == null) throw new InvalidOperationException("QA mode is not active.");
                    string fixtureName = (string)request["name"];
                    if (Path.GetFileName(fixtureName) != fixtureName || !Regex.IsMatch(fixtureName, @"\.hei[cf]$", RegexOptions.IgnoreCase)) throw new IOException("Invalid fixture name.");
                    string fixturePath = Path.Combine(qaFixtures, fixtureName);
                    response["data"] = Convert.ToBase64String(File.ReadAllBytes(fixturePath));
                    response["name"] = fixtureName;
                    break;
                case "qaControl":
                    if (qaFixtures == null) throw new InvalidOperationException("QA mode is not active.");
                    if (request.ContainsKey("confirm")) qaConfirm = (bool)request["confirm"];
                    if (request.ContainsKey("cancelFile")) qaCancelFile = (bool)request["cancelFile"];
                    if (request.ContainsKey("cancelFolder")) qaCancelFolder = (bool)request["cancelFolder"];
                    if (request.ContainsKey("missingFolder") && (bool)request["missingFolder"]) chosenFolder = Path.Combine(testOutput, "does-not-exist");
                    if (request.ContainsKey("restoreFolder") && (bool)request["restoreFolder"]) chosenFolder = testOutput;
                    if (request.ContainsKey("width") && request.ContainsKey("height"))
                    {
                        double scale = GetDpiForWindow(Handle) / 96.0;
                        ClientSize = new Size((int)(Convert.ToInt32(request["width"]) * scale), (int)(Convert.ToInt32(request["height"]) * scale));
                    }
                    response["busy"] = busy;
                    response["unsaved"] = unsavedCount;
                    break;
                case "qaRemoveOutput":
                    if (qaFixtures == null) throw new InvalidOperationException("QA mode is not active.");
                    string outputName = (string)request["name"];
                    if (Path.GetFileName(outputName) != outputName) throw new IOException("Invalid test filename.");
                    string outputPath = Path.Combine(testOutput, outputName);
                    if (!savedPaths.Contains(outputPath)) throw new IOException("Only test-generated files can be removed.");
                    File.Delete(outputPath);
                    break;
                case "qaLog":
                    if (qaFixtures == null) throw new InvalidOperationException("QA mode is not active.");
                    File.AppendAllText(Path.Combine(testOutput, "qa-log.txt"), (string)request["message"] + Environment.NewLine);
                    break;
#endif
                case "testResult":
                    if (testOutput != null)
                    {
                        File.WriteAllText(Path.Combine(testOutput, "result.txt"), (string)request["message"]);
                        if (request.ContainsKey("display")) File.WriteAllText(Path.Combine(testOutput, "display.txt"), "Window DPI: " + GetDpiForWindow(Handle) + "\r\nBrowser metrics: " + request["display"]);
                        BeginInvoke(new Action(async () =>
                        {
                            try { using (var screenshot = File.Create(Path.Combine(testOutput, "result-screen.png"))) await browser.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, screenshot); } catch {}
                            Close();
                        }));
                    }
                    break;
                default: throw new InvalidOperationException("Unknown desktop action.");
            }
            browser.CoreWebView2.PostWebMessageAsJson(json.Serialize(response));
        }
        catch (Exception error)
        {
            if (action == "beginFile" || action == "writeChunk" || action == "finishFile" || action == "beginZip" || action == "beginZipEntry" || action == "finishZipEntry" || action == "finishZip" || action == "abortFile") AbortFile();
            if (request != null && request.ContainsKey("id"))
                browser.CoreWebView2.PostWebMessageAsJson(json.Serialize(new { id = request["id"], ok = false, error = error.Message }));
        }
    }

    bool BeginFile(string name, bool batch)
    {
        AbortFile();
        if (String.IsNullOrWhiteSpace(name) || Path.GetFileName(name) != name || name.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 || Regex.IsMatch(name, @"^(CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³]|CONIN\$|CONOUT\$)(?:\.|$)", RegexOptions.IgnoreCase)) throw new IOException("Invalid output file name.");
        string extension = Path.GetExtension(name).ToLowerInvariant();
        if (extension != ".jpg" && extension != ".jpeg" && extension != ".png" && extension != ".webp" && extension != ".zip" && extension != ".csv") throw new IOException("Unsupported output format.");
        string path;
        overwriteAllowed = false;
#if RELEASE_QA
        if (qaFixtures != null && qaCancelFile) { qaCancelFile = false; return false; }
#endif
        if (batch)
        {
            if (chosenFolder == null) throw new IOException("Choose a destination folder first.");
            path = AvailableFile(Path.Combine(chosenFolder, name));
        }
        else if (testOutput != null) { path = Path.Combine(testOutput, name); overwriteAllowed = File.Exists(path); }
        else
        {
            using (var dialog = new SaveFileDialog { FileName = name, DefaultExt = extension.Substring(1), Filter = extension.Substring(1).ToUpperInvariant() + " files (*" + extension + ")|*" + extension, AddExtension = true, OverwritePrompt = false, CheckPathExists = true, RestoreDirectory = true })
            {
                if (dialog.ShowDialog(this) != DialogResult.OK) return false;
                path = dialog.FileName;
            }
            if (!String.Equals(Path.GetExtension(path), extension, StringComparison.OrdinalIgnoreCase)) throw new IOException("The saved file must use the " + extension + " extension.");
            if (File.Exists(path))
            {
                if (MessageBox.Show("Replace the existing file?\r\n" + Path.GetFileName(path), Text, MessageBoxButtons.YesNo, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) != DialogResult.Yes) return false;
                overwriteAllowed = true;
            }
        }
        pendingPath = path;
        batchSave = batch;
        temporaryPath = Path.Combine(Path.GetDirectoryName(path), ".sebylo-" + Guid.NewGuid().ToString("N") + ".tmp");
        pendingStream = new FileStream(temporaryPath, FileMode.CreateNew, FileAccess.Write, FileShare.None);
        return true;
    }

    static string AvailableFile(string path)
    {
        string candidate = path;
        string folder = Path.GetDirectoryName(path), stem = Path.GetFileNameWithoutExtension(path), extension = Path.GetExtension(path);
        int index = 2, suffix;
        Match match = Regex.Match(stem, @"^(.*) \((\d+)\)$");
        if (match.Success && Int32.TryParse(match.Groups[2].Value, out suffix) && suffix >= 2 && suffix < Int32.MaxValue - 1000)
        {
            stem = match.Groups[1].Value;
            index = suffix + 1;
        }
        while (File.Exists(candidate) || Directory.Exists(candidate)) candidate = Path.Combine(folder, stem + " (" + index++ + ")" + extension);
        return candidate;
    }

    string FinishFile()
    {
        if (pendingStream == null) throw new InvalidOperationException("No file is open.");
        pendingStream.Flush(true);
        pendingStream.Dispose();
        pendingStream = null;
        if (batchSave)
        {
            string requested = pendingPath;
            for (int attempt = 0; ; attempt++)
            {
                pendingPath = AvailableFile(requested);
                try { File.Move(temporaryPath, pendingPath); break; }
                catch (IOException) { if (attempt >= 19 || (!File.Exists(pendingPath) && !Directory.Exists(pendingPath))) throw; }
            }
        }
        else if (overwriteAllowed)
        {
            if (!MoveFileEx(temporaryPath, pendingPath, 0x1 | 0x8)) throw new Win32Exception(Marshal.GetLastWin32Error());
        }
        else File.Move(temporaryPath, pendingPath);
        string savedPath = pendingPath;
        savedPaths.Add(savedPath);
        temporaryPath = null;
        pendingPath = null;
        return savedPath;
    }

    void AbortFile()
    {
        if (zipEntryStream != null) { try { zipEntryStream.Dispose(); } catch (IOException) {} zipEntryStream = null; }
        if (zipArchive != null) { try { zipArchive.Dispose(); } catch (IOException) {} zipArchive = null; }
        if (pendingStream != null) { try { pendingStream.Dispose(); } catch (IOException) {} catch (UnauthorizedAccessException) {} pendingStream = null; }
        if (temporaryPath != null) { try { File.Delete(temporaryPath); } catch (IOException) {} catch (UnauthorizedAccessException) {} }
        temporaryPath = null;
        pendingPath = null;
    }

#if RELEASE_QA
    async Task RunReleaseTest(bool loaded)
    {
        try
        {
            if (!loaded) throw new IOException("The desktop page did not load.");
            await Task.Delay(750);
            await browser.CoreWebView2.ExecuteScriptAsync(File.ReadAllText(Path.Combine(qaFixtures, "qa-suite.js")));
        }
        catch (Exception error) { File.WriteAllText(Path.Combine(testOutput, "result.txt"), "FAIL: " + error); Close(); }
    }
#endif
    async Task RunSelfTest(bool loaded)
    {
        try
        {
            if (!loaded) throw new IOException("The desktop page did not load.");
            await Task.Delay(300);
            try { using (var screenshot = File.Create(Path.Combine(testOutput, "empty-screen.png"))) await browser.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, screenshot); } catch {}
            await browser.CoreWebView2.ExecuteScriptAsync("document.getElementById('theme').click()");
            await Task.Delay(200);
            try { using (var screenshot = File.Create(Path.Combine(testOutput, "dark-screen.png"))) await browser.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, screenshot); } catch {}
            await browser.CoreWebView2.ExecuteScriptAsync("document.getElementById('theme').click();document.getElementById('destinationTab').click()");
            await Task.Delay(200);
            try { using (var screenshot = File.Create(Path.Combine(testOutput, "destination-screen.png"))) await browser.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, screenshot); } catch {}
            await browser.CoreWebView2.ExecuteScriptAsync("document.getElementById('conversionTab').click()");
            await browser.CoreWebView2.ExecuteScriptAsync("document.getElementById('appearance-toggle').click()");
            await Task.Delay(400);
            try { using (var screenshot = File.Create(Path.Combine(testOutput, "palette-screen.png"))) await browser.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, screenshot); } catch {}
            await browser.CoreWebView2.ExecuteScriptAsync("document.querySelector('[data-palette=sunset]').click();document.getElementById('appearance-toggle').click()");
            await Task.Delay(350);
            try { using (var screenshot = File.Create(Path.Combine(testOutput, "sunset-screen.png"))) await browser.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, screenshot); } catch {}
            await browser.CoreWebView2.ExecuteScriptAsync("document.getElementById('appearance-toggle').click();document.querySelector('[data-palette=aurora]').click();document.getElementById('appearance-toggle').click();document.getElementById('quick-toggle').click()");
            await Task.Delay(400);
            try { using (var screenshot = File.Create(Path.Combine(testOutput, "quick-screen.png"))) await browser.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, screenshot); } catch {}
            await browser.CoreWebView2.ExecuteScriptAsync("document.getElementById('quick-toggle').click()");
            string sample = Convert.ToBase64String(File.ReadAllBytes(testImage));
            string script = @"(async()=>{try{const raw=Uint8Array.from(atob('" + sample + @"'),c=>c.charCodeAt(0));const file=new File([raw],'sample.heic',{type:'image/heic'});const copy=new File([raw],'sample.heic',{type:'image/heic'});const broken=new File(['not an image'],'broken.heic');const expected={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'};if(document.documentElement.dataset.palette!=='aurora'||document.getElementById('quick-toggle').getAttribute('aria-expanded')!=='false')throw Error('Appearance/menu regression');await chooseFolder();addFiles([file,copy,broken]);for(const ext of Object.keys(expected)){document.querySelector('input[value='+ext+']').click();$('edge').value=ext==='jpg'?'0':'1080';await convertAll();if(completed().length!==2||items.filter(x=>x.state==='failed').length!==1)throw Error('Unexpected results '+ext+': '+items.map(x=>x.error));if(items[0].outputName===items[1].outputName)throw Error('Duplicate output');for(const item of completed()){if(item.result.type!==expected[ext]||(ext==='jpg'?item.width!==item.sourceWidth||item.height!==item.sourceHeight:Math.max(item.width,item.height)!==1080))throw Error('Bad result '+ext);const saved=await saveBlob(item.result,item.outputName,true);if(!saved)throw Error('Save canceled');}if(ext==='webp'){if(!await saveArchive())throw Error('ZIP canceled');}}const job=convertImage(file,getSettings());activeJob.cancel();try{await job;throw Error('Cancellation failed');}catch(error){if(!(error instanceof Cancelled))throw error;}$('suffix').value='_auto';$('autoSave').checked=true;await convertAll();if(items.filter(x=>x.state==='saved').length!==2||completed().length!==0)throw Error('Automatic saving failed: '+items.map(x=>x.error||x.saveError));if(!await saveArchive('saved-images.zip'))throw Error('Saved ZIP failed');if(!await saveBlob(reportBlob(),'conversion-report.csv',false))throw Error('CSV save failed');await desktopRequest('testResult',{message:'PASS',display:JSON.stringify({devicePixelRatio:window.devicePixelRatio,width:innerWidth,height:innerHeight,screenWidth:screen.width,screenHeight:screen.height})});}catch(e){await desktopRequest('testResult',{message:'FAIL: '+e.stack});}})();";
            await browser.CoreWebView2.ExecuteScriptAsync(script);
        }
        catch (Exception error) { File.WriteAllText(Path.Combine(testOutput, "result.txt"), "FAIL: " + error); Close(); }
    }
}

using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Windows.Forms;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text;

namespace SLDiagnostico;

internal static class Program
{
    [STAThread]
    static void Main()
    {
        ApplicationConfiguration.Initialize();
        Application.Run(new MainForm());
    }
}

public sealed class MainForm : Form
{
    private readonly TextBox _target = new() { Width = 260, Text = "1.1.1.1" };
    private readonly TextBox _contract = new() { Width = 170 };
    private readonly TextBox _technician = new() { Width = 170 };
    private readonly RichTextBox _log = new() { Dock = DockStyle.Fill, ReadOnly = true, BackColor = Color.FromArgb(13, 22, 37), ForeColor = Color.FromArgb(225, 236, 248), Font = new Font("Consolas", 9.5f), BorderStyle = BorderStyle.None };
    private readonly Label _status = new() { AutoSize = true, ForeColor = Color.FromArgb(0, 102, 204), Text = "Pronto para testar" };
    private readonly List<Button> _buttons = new();
    private readonly Button _fullButton = new() { Text = "DIAGNÓSTICO COMPLETO", Width = 220, Height = 42, BackColor = Color.FromArgb(0, 102, 204), ForeColor = Color.White, FlatStyle = FlatStyle.Flat, Font = new Font("Segoe UI", 9, FontStyle.Bold) };

    public MainForm()
    {
        Text = "SL Diagnóstico | Sem Limite Telecom";
        Width = 1180; Height = 790; MinimumSize = new Size(980, 650);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(241, 245, 250);
        Font = new Font("Segoe UI", 9);

        var header = new Panel { Dock = DockStyle.Top, Height = 86, BackColor = Color.FromArgb(8, 35, 72) };
        header.Controls.Add(new Label { Text = "SL DIAGNÓSTICO", ForeColor = Color.White, Font = new Font("Segoe UI", 21, FontStyle.Bold), AutoSize = true, Location = new Point(20, 10) });
        header.Controls.Add(new Label { Text = "SEM LIMITE TELECOM  •  Diagnóstico de rede para suporte técnico", ForeColor = Color.FromArgb(174, 208, 240), AutoSize = true, Location = new Point(23, 51) });

        var input = new FlowLayoutPanel { Dock = DockStyle.Top, Height = 102, BackColor = Color.White, Padding = new Padding(14, 12, 10, 8), WrapContents = true };
        input.Controls.Add(Field("IP ou domínio do cliente", _target));
        input.Controls.Add(Field("Contrato (opcional)", _contract));
        input.Controls.Add(Field("Técnico", _technician));
        _fullButton.Margin = new Padding(16, 22, 4, 4);
        _fullButton.Click += async (_, _) => await SafeRun(RunFullAsync);
        input.Controls.Add(_fullButton);

        var sidebar = new FlowLayoutPanel { Dock = DockStyle.Left, Width = 205, FlowDirection = FlowDirection.TopDown, WrapContents = false, AutoScroll = true, Padding = new Padding(12), BackColor = Color.FromArgb(225, 235, 247) };
        AddButton(sidebar, "Ping / perda", RunPingAsync);
        AddButton(sidebar, "DNS / resolução", RunDnsAsync);
        AddButton(sidebar, "Traceroute", () => RunCommandAsync("TRACEROUTE", "tracert.exe", "-d -h 25 -w 800", Target));
        AddButton(sidebar, "IP / gateway", () => RunCommandAsync("CONFIGURAÇÃO IP", "ipconfig.exe", "/all"));
        AddButton(sidebar, "Tabela de rotas", () => RunCommandAsync("TABELA DE ROTAS", "route.exe", "print"));
        AddButton(sidebar, "Portas TCP", RunPortsAsync);
        AddButton(sidebar, "MTU / fragmentação", RunMtuAsync);
        AddButton(sidebar, "Acesso HTTP / HTTPS", RunWebAsync);
        AddButton(sidebar, "Limpar resultados", () => { _log.Clear(); return Task.CompletedTask; });
        AddButton(sidebar, "Exportar relatório", ExportReportAsync);

        var footer = new Panel { Dock = DockStyle.Bottom, Height = 34, BackColor = Color.White, Padding = new Padding(12, 7, 8, 4) };
        footer.Controls.Add(_status);
        Controls.Add(_log);
        Controls.Add(sidebar);
        Controls.Add(input);
        Controls.Add(header);
        Controls.Add(footer);

        Write("SL DIAGNÓSTICO — SEM LIMITE TELECOM\r\n");
        Write("Informe o IP ou domínio do cliente. Os testes são executados a partir deste computador.\r\n");
        Write("Atenção: um IP privado só será alcançável se houver rota/VPN/acesso à mesma rede. Um salto sem resposta no traceroute não prova perda de tráfego.\r\n\r\n");
    }

    private string Target => _target.Text.Trim();

    private static Control Field(string caption, Control control)
    {
        var p = new FlowLayoutPanel { FlowDirection = FlowDirection.TopDown, AutoSize = true, WrapContents = false, Margin = new Padding(4, 0, 12, 0) };
        p.Controls.Add(new Label { Text = caption, AutoSize = true, ForeColor = Color.FromArgb(45, 60, 80) });
        p.Controls.Add(control);
        return p;
    }

    private void AddButton(FlowLayoutPanel panel, string caption, Func<Task> action)
    {
        var b = new Button { Text = caption, Width = 174, Height = 38, Margin = new Padding(2, 4, 2, 4), BackColor = Color.White, ForeColor = Color.FromArgb(12, 48, 88), FlatStyle = FlatStyle.Flat, TextAlign = ContentAlignment.MiddleLeft, Padding = new Padding(10, 0, 0, 0) };
        b.Click += async (_, _) => await SafeRun(action);
        panel.Controls.Add(b); _buttons.Add(b);
    }

    private void Write(string text)
    {
        if (_log.InvokeRequired) { _log.Invoke(new Action(() => Write(text))); return; }
        _log.AppendText(text);
        _log.SelectionStart = _log.TextLength;
        _log.ScrollToCaret();
    }

    private void Section(string title) => Write($"\r\n========== {title} | {DateTime.Now:dd/MM/yyyy HH:mm:ss} ==========\r\n");

    private async Task SafeRun(Func<Task> action)
    {
        SetBusy(true);
        try { await action(); _status.Text = "Teste concluído"; }
        catch (Exception ex) { Write("ERRO: " + ex.Message + "\r\n"); _status.Text = "Teste finalizado com erro"; }
        finally { SetBusy(false); }
    }

    private void SetBusy(bool busy)
    {
        _fullButton.Enabled = !busy;
        foreach (var b in _buttons) b.Enabled = !busy;
        _status.Text = busy ? "Executando teste..." : "Pronto para testar";
        UseWaitCursor = busy;
    }

    private void ValidateTarget()
    {
        if (string.IsNullOrWhiteSpace(Target)) throw new InvalidOperationException("Informe um IP ou domínio.");
        if (Target.Any(char.IsWhiteSpace) || Target.Contains('/') || Target.Contains('\\'))
            throw new InvalidOperationException("Informe somente um IP ou nome de domínio, sem caminho ou espaços.");
    }

    private async Task RunFullAsync()
    {
        ValidateTarget();
        Section("DIAGNÓSTICO COMPLETO");
        Write($"Destino: {Target}\r\nTécnico: {_technician.Text}\r\nContrato: {_contract.Text}\r\n");
        await RunCommandAsync("IP LOCAL / GATEWAY", "ipconfig.exe", "/all");
        await RunPingAsync();
        await RunDnsAsync();
        await RunCommandAsync("TRACEROUTE", "tracert.exe", "-d -h 25 -w 800", Target);
        await RunPortsAsync();
        await RunMtuAsync();
        await RunWebAsync();
        Write("\r\nFIM DO DIAGNÓSTICO. Revise os resultados antes de concluir a causa da falha.\r\n");
    }

    private async Task RunPingAsync()
    {
        ValidateTarget(); Section("PING E PERDA DE PACOTES");
        using var ping = new Ping();
        int received = 0; long sum = 0, min = long.MaxValue, max = 0;
        for (int i = 1; i <= 10; i++)
        {
            try
            {
                var reply = await ping.SendPingAsync(Target, 2200);
                if (reply.Status == IPStatus.Success)
                {
                    received++; sum += reply.RoundtripTime;
                    min = Math.Min(min, reply.RoundtripTime); max = Math.Max(max, reply.RoundtripTime);
                    Write($"Resposta {i}: {reply.Address} — {reply.RoundtripTime} ms — TTL {reply.Options?.Ttl}\r\n");
                }
                else Write($"Tentativa {i}: {reply.Status}\r\n");
            }
            catch (Exception ex) { Write($"Tentativa {i}: {ex.Message}\r\n"); }
        }
        Write($"Resumo: enviados 10 | recebidos {received} | perda {(10 - received) * 10}%");
        if (received > 0) Write($" | média {sum / (double)received:0.0} ms | mínimo {min} ms | máximo {max} ms");
        Write("\r\n");
    }

    private async Task RunDnsAsync()
    {
        ValidateTarget(); Section("DNS / RESOLUÇÃO DE NOMES");
        try
        {
            var ips = await Dns.GetHostAddressesAsync(Target);
            foreach (var ip in ips) Write($"Endereço: {ip} ({ip.AddressFamily})\r\n");
            if (ips.Length == 0) Write("Nenhum endereço retornado.\r\n");
        }
        catch (Exception ex) { Write("Falha na resolução: " + ex.Message + "\r\n"); }
        if (IPAddress.TryParse(Target, out var address))
        {
            try { var ptr = await Dns.GetHostEntryAsync(address); Write($"PTR: {ptr.HostName}\r\n"); }
            catch { Write("PTR: sem registro reverso ou consulta não respondida.\r\n"); }
        }
    }

    private async Task RunPortsAsync()
    {
        ValidateTarget(); Section("PORTAS TCP COMUNS");
        int[] ports = { 21, 22, 23, 25, 53, 80, 110, 143, 443, 445, 3389, 8080, 8291 };
        foreach (int port in ports)
        {
            using var client = new TcpClient();
            using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(1.8));
            try
            {
                await client.ConnectAsync(Target, port, cts.Token);
                Write($"TCP {port}: ABERTA\r\n");
            }
            catch (OperationCanceledException) { Write($"TCP {port}: SEM RESPOSTA / POSSIVELMENTE FILTRADA\r\n"); }
            catch (SocketException ex)
            {
                var state = ex.SocketErrorCode == SocketError.ConnectionRefused ? "FECHADA (conexão recusada)" : $"INACESSÍVEL ({ex.SocketErrorCode})";
                Write($"TCP {port}: {state}\r\n");
            }
            catch (Exception ex) { Write($"TCP {port}: erro ({ex.Message})\r\n"); }
        }
        Write("Teste limitado a portas TCP conhecidas. Faça testes somente em destinos autorizados. UDP genérico não permite classificar porta aberta com confiabilidade usando apenas uma tentativa genérica.\r\n");
    }

    private async Task RunMtuAsync()
    {
        ValidateTarget(); Section("MTU / TESTE DE FRAGMENTAÇÃO IPv4");
        foreach (int payload in new[] { 1472, 1464, 1452, 1400, 1300, 1200 })
            await RunCommandAsync($"PING DF — payload {payload}", "ping.exe", $"-4 -n 1 -w 1800 -f -l {payload}", Target);
        Write("Referência: payload ICMP + 28 bytes = tamanho aproximado do pacote IP. ICMP bloqueado no destino pode impedir uma conclusão definitiva.\r\n");
    }

    private async Task RunWebAsync()
    {
        ValidateTarget(); Section("HTTP / HTTPS");
        string host = Target;
        if (host.StartsWith("http://", StringComparison.OrdinalIgnoreCase)) host = host[7..];
        if (host.StartsWith("https://", StringComparison.OrdinalIgnoreCase)) host = host[8..];
        host = host.TrimEnd('/');
        using var http = new HttpClient(new HttpClientHandler { AllowAutoRedirect = true }) { Timeout = TimeSpan.FromSeconds(8) };
        foreach (var scheme in new[] { "https://", "http://" })
        {
            var url = scheme + host;
            try
            {
                using var req = new HttpRequestMessage(HttpMethod.Head, url);
                using var res = await http.SendAsync(req);
                Write($"{url} — HTTP {(int)res.StatusCode} {res.ReasonPhrase} — destino final: {res.RequestMessage?.RequestUri}\r\n");
            }
            catch (Exception ex) { Write($"{url} — falha: {ex.Message}\r\n"); }
        }
    }

    private async Task RunCommandAsync(string title, string file, string arguments, string? target = null)
    {
        Section(title);
        var psi = new ProcessStartInfo(file) { UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true, CreateNoWindow = true };
        foreach (var arg in arguments.Split(' ', StringSplitOptions.RemoveEmptyEntries)) psi.ArgumentList.Add(arg);
        if (target is not null) psi.ArgumentList.Add(target);
        using var process = new Process { StartInfo = psi };
        try
        {
            process.Start();
            var stdoutTask = process.StandardOutput.ReadToEndAsync();
            var stderrTask = process.StandardError.ReadToEndAsync();
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(35));
            try { await process.WaitForExitAsync(timeout.Token); }
            catch (OperationCanceledException) { process.Kill(true); Write("Comando interrompido por limite de tempo.\r\n"); }
            var stdout = await stdoutTask;
            var error = await stderrTask;
            if (!string.IsNullOrWhiteSpace(stdout)) Write(stdout);
            if (!string.IsNullOrWhiteSpace(error)) Write(error);
            if (string.IsNullOrWhiteSpace(stdout) && string.IsNullOrWhiteSpace(error)) Write($"Comando concluído (código {process.ExitCode}).\r\n");
        }
        catch (Exception ex) { Write($"Não foi possível executar {file}: {ex.Message}\r\n"); }
    }

    private Task ExportReportAsync()
    {
        using var dialog = new SaveFileDialog { Filter = "Relatório SL (*.txt)|*.txt", FileName = $"SL_Diagnostico_{DateTime.Now:yyyyMMdd_HHmmss}.txt" };
        if (dialog.ShowDialog() == DialogResult.OK)
        {
            var report = new StringBuilder();
            report.AppendLine("SL DIAGNÓSTICO — SEM LIMITE TELECOM");
            report.AppendLine($"Data: {DateTime.Now:dd/MM/yyyy HH:mm:ss}");
            report.AppendLine($"Técnico: {_technician.Text}");
            report.AppendLine($"Contrato: {_contract.Text}");
            report.AppendLine($"Destino: {Target}");
            report.AppendLine(new string('-', 76));
            report.Append(_log.Text);
            File.WriteAllText(dialog.FileName, report.ToString(), Encoding.UTF8);
            _status.Text = "Relatório exportado";
        }
        return Task.CompletedTask;
    }
}
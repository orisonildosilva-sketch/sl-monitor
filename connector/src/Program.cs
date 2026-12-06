using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Hosting.WindowsServices;

var builder = Host.CreateApplicationBuilder(new HostApplicationBuilderSettings
{
    Args = args,
    ContentRootPath = AppContext.BaseDirectory
});
builder.Services.AddWindowsService(options => options.ServiceName = "SL Monitor Connector");
builder.Services.AddHostedService<ConnectorWorker>();
await builder.Build().RunAsync();

sealed class ConnectorWorker : BackgroundService
{
    private readonly ILogger<ConnectorWorker> _logger;
    private readonly HttpClient _http = new() { Timeout = TimeSpan.FromSeconds(20) };
    private readonly IConfiguration _config;
    public ConnectorWorker(ILogger<ConnectorWorker> logger, IConfiguration config) { _logger = logger; _config = config; }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var apiBase = _config["SLMONITOR_API"]?.TrimEnd('/');
        var connectorKey = _config["CONNECTOR_KEY"];
        var zabbixUrl = _config["ZABBIX_URL"];
        var zabbixUser = _config["ZABBIX_USERNAME"];
        var zabbixPassword = _config["ZABBIX_PASSWORD"];
        var interval = Math.Clamp(_config.GetValue<int?>("POLL_INTERVAL_SECONDS") ?? 60, 30, 600);
        if (string.IsNullOrWhiteSpace(apiBase) || string.IsNullOrWhiteSpace(connectorKey) ||
            string.IsNullOrWhiteSpace(zabbixUrl) || string.IsNullOrWhiteSpace(zabbixUser) || string.IsNullOrWhiteSpace(zabbixPassword))
        {
            _logger.LogError("Configuração incompleta. Edite appsettings.json; valores secretos não serão registrados.");
            return;
        }

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                var version = await Rpc("apiinfo.version", new { }, null, zabbixUrl, stoppingToken);
                var auth = await Rpc("user.login", new { user = zabbixUser, password = zabbixPassword }, null, zabbixUrl, stoppingToken);
                var hosts = await Rpc("host.get", new {
                    output = new[] { "hostid", "host", "name", "status", "description" },
                    selectInterfaces = new[] { "interfaceid", "ip", "dns", "available", "type" },
                    selectGroups = new[] { "groupid", "name" },
                    sortfield = "name"
                }, auth?.GetString(), zabbixUrl, stoppingToken);

                var report = new { agent_version = "0.1.0", zabbix_version = version?.GetString() ?? "unknown", hosts = hosts ?? JsonDocument.Parse("[]").RootElement };
                using var request = new HttpRequestMessage(HttpMethod.Post, apiBase + "/api/v1/connector/report");
                request.Headers.Add("X-Connector-Key", connectorKey);
                request.Content = JsonContent.Create(report);
                using var response = await _http.SendAsync(request, stoppingToken);
                response.EnsureSuccessStatusCode();
                _logger.LogInformation("Relatório enviado ao SL Monitor. Hosts recebidos: {Count}", hosts?.GetArrayLength() ?? 0);
                await Task.Delay(TimeSpan.FromSeconds(interval), stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception ex)
            {
                _logger.LogWarning("Falha temporária no ciclo de sincronização ({Type}). Nova tentativa em 30 segundos.", ex.GetType().Name);
                await Task.Delay(TimeSpan.FromSeconds(30), stoppingToken);
            }
        }
    }

    private async Task<JsonElement?> Rpc(string method, object parameters, string? auth, string url, CancellationToken ct)
    {
        var body = new Dictionary<string, object?> { ["jsonrpc"] = "2.0", ["method"] = method, ["params"] = parameters, ["id"] = 1 };
        if (auth != null) body["auth"] = auth;
        using var response = await _http.PostAsJsonAsync(url, body, ct);
        response.EnsureSuccessStatusCode();
        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync(ct));
        if (doc.RootElement.TryGetProperty("error", out _)) throw new InvalidOperationException("A API Zabbix retornou erro JSON-RPC.");
        return doc.RootElement.TryGetProperty("result", out var result) ? result.Clone() : null;
    }
}

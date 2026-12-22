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
                    selectInterfaces = new[] { "interfaceid", "ip", "dns", "available", "type", "main", "useip", "port" },
                    selectGroups = new[] { "groupid", "name" },
                    sortfield = "name"
                }, auth?.GetString(), zabbixUrl, stoppingToken);

                var hostIds = new List<string>();
                if (hosts is JsonElement hostArray && hostArray.ValueKind == JsonValueKind.Array)
                    foreach (var host in hostArray.EnumerateArray())
                        if (host.TryGetProperty("hostid", out var hostId) && hostId.ValueKind == JsonValueKind.String)
                            hostIds.Add(hostId.GetString()!);
                JsonElement items = JsonDocument.Parse("[]").RootElement;
                JsonElement discoveryRules = JsonDocument.Parse("[]").RootElement;
                if (hostIds.Count > 0)
                {
                    var itemResult = await Rpc("item.get", new {
                        output = new[] { "itemid", "hostid", "interfaceid", "name", "key_", "lastvalue", "units", "lastclock", "value_type", "status", "flags" },
                        selectItemDiscovery = "extend",
                        hostids = hostIds,
                        monitored = true,
                        sortfield = "name",
                        limit = 20000
                    }, auth?.GetString(), zabbixUrl, stoppingToken);
                    if (itemResult is JsonElement itemArray && itemArray.ValueKind == JsonValueKind.Array)
                        items = itemArray.Clone();
                    // Regras LLD do Zabbix 4.4: identifica descoberta de placas, PONs e ONUs.
                    try
                    {
                        var discoveryResult = await Rpc("discoveryrule.get", new {
                            output = new[] { "itemid", "hostid", "name", "key_", "status", "delay", "type" },
                            hostids = hostIds,
                            sortfield = "name",
                            limit = 10000
                        }, auth?.GetString(), zabbixUrl, stoppingToken);
                        if (discoveryResult is JsonElement discoveryArray && discoveryArray.ValueKind == JsonValueKind.Array)
                            discoveryRules = discoveryArray.Clone();
                    }
                    catch (Exception ex)
                    {
                        _logger.LogWarning("Falha ao coletar regras de descoberta LLD do Zabbix ({Type}).", ex.GetType().Name);
                    }
                }

                JsonElement triggers = JsonDocument.Parse("[]").RootElement;
                JsonElement events = JsonDocument.Parse("[]").RootElement;
                if (hostIds.Count > 0)
                {
                try
                {
                    var triggerResult = await Rpc("trigger.get", new {
                        output = new[] { "triggerid", "description", "priority", "status", "value", "lastchange" },
                        hostids = hostIds,
                        active = true,
                        expandDescription = true,
                        selectHosts = new[] { "hostid", "name" },
                        selectLastEvent = "extend",
                        sortfield = "priority",
                        sortorder = "DESC",
                        limit = 10000
                    }, auth?.GetString(), zabbixUrl, stoppingToken);
                    if (triggerResult is JsonElement triggerArray && triggerArray.ValueKind == JsonValueKind.Array)
                        triggers = triggerArray.Clone();
                }
                catch (Exception ex)
                {
                    _logger.LogWarning("Falha ao coletar triggers do Zabbix ({Type}).", ex.GetType().Name);
                }

                try
                {
                    var eventResult = await Rpc("event.get", new {
                        output = new[] { "eventid", "objectid", "clock", "value", "acknowledged", "severity", "name", "r_eventid" },
                        source = 0,
                        @object = 0,
                        hostids = hostIds,
                        selectHosts = new[] { "hostid", "name" },
                        time_from = DateTimeOffset.UtcNow.AddHours(-24).ToUnixTimeSeconds(),
                        sortfield = "clock",
                        sortorder = "DESC",
                        limit = 5000
                    }, auth?.GetString(), zabbixUrl, stoppingToken);
                    if (eventResult is JsonElement eventArray && eventArray.ValueKind == JsonValueKind.Array)
                        events = eventArray.Clone();
                }
                catch (Exception ex)
                {
                    _logger.LogWarning("Falha ao coletar eventos do Zabbix ({Type}).", ex.GetType().Name);
                }
                }

                // Preserva problemas que começaram há mais de 24 horas: trigger.get
                // fornece o último evento para triggers que continuam em estado de problema.
                if (triggers.ValueKind == JsonValueKind.Array && events.ValueKind == JsonValueKind.Array)
                {
                    var mergedEvents = events.EnumerateArray().ToList();
                    var knownEventIds = new HashSet<string>(mergedEvents
                        .Where(x => x.TryGetProperty("eventid", out _))
                        .Select(x => x.GetProperty("eventid").GetString() ?? ""));
                    foreach (var trigger in triggers.EnumerateArray())
                    {
                        if (!trigger.TryGetProperty("value", out var triggerValue) ||
                            triggerValue.GetString() != "1" ||
                            !trigger.TryGetProperty("lastEvent", out var lastEvent) ||
                            lastEvent.ValueKind != JsonValueKind.Object ||
                            !lastEvent.TryGetProperty("eventid", out var lastEventId))
                            continue;
                        var eventId = lastEventId.GetString();
                        if (string.IsNullOrWhiteSpace(eventId) || !knownEventIds.Add(eventId))
                            continue;
                        var triggerId = trigger.TryGetProperty("triggerid", out var idValue) ? idValue.GetString() : null;
                        var clock = lastEvent.TryGetProperty("clock", out var clockValue) ? clockValue.GetString() : null;
                        var acknowledged = lastEvent.TryGetProperty("acknowledged", out var ackValue) ? ackValue.GetString() : "0";
                        var severity = trigger.TryGetProperty("priority", out var priorityValue) ? priorityValue.GetString() : "0";
                        var name = trigger.TryGetProperty("description", out var descriptionValue) ? descriptionValue.GetString() : "Problema ativo no Zabbix";
                        mergedEvents.Add(JsonSerializer.SerializeToElement(new Dictionary<string, object?>
                        {
                            ["eventid"] = eventId,
                            ["objectid"] = triggerId,
                            ["clock"] = clock,
                            ["value"] = "1",
                            ["acknowledged"] = acknowledged,
                            ["severity"] = severity,
                            ["name"] = name
                        }));
                    }
                    events = JsonDocument.Parse(JsonSerializer.Serialize(mergedEvents)).RootElement.Clone();
                }

                var report = new { agent_version = "0.3.0", zabbix_version = version?.GetString() ?? "unknown",
                    hosts = hosts ?? JsonDocument.Parse("[]").RootElement, items, discovery_rules = discoveryRules, triggers, events };
                using var request = new HttpRequestMessage(HttpMethod.Post, apiBase + "/api/v1/connector/report");
                request.Headers.Add("X-Connector-Key", connectorKey);
                request.Content = JsonContent.Create(report);
                using var response = await _http.SendAsync(request, stoppingToken);
                response.EnsureSuccessStatusCode();
                _logger.LogInformation("Relatório enviado ao SL Monitor. Hosts recebidos: {Count}; itens monitorados: {ItemCount}", hosts?.GetArrayLength() ?? 0, items.GetArrayLength());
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

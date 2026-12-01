(() => {
  const indicator = document.getElementById("status-indicator");
  const statusHeading = document.getElementById("service-status");
  const statusDetail = document.getElementById("status-detail");
  const connection = document.getElementById("bot-connection");
  const uptime = document.getElementById("bot-uptime");
  const latency = document.getElementById("bot-latency");
  const serverCount = document.getElementById("server-count");
  const lastChecked = document.getElementById("last-checked");
  const refreshButton = document.getElementById("status-refresh");

  if (
    !indicator ||
    !statusHeading ||
    !statusDetail ||
    !connection ||
    !uptime ||
    !latency ||
    !serverCount ||
    !lastChecked ||
    !refreshButton
  ) {
    throw new Error("The status page is missing required elements.");
  }

  const healthUrl = (() => {
    try {
      const url = new URL(window.GIANT_DIRECTORY_CONFIG?.botApiUrl);
      const localHttp =
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(url.hostname);
      if (
        (url.protocol !== "https:" && !localHttp) ||
        url.pathname.replace(/\/+$/, "") !== "/security"
      ) {
        return null;
      }
      url.pathname = "/health";
      url.search = "";
      url.hash = "";
      return url.href;
    } catch {
      return null;
    }
  })();

  const formatUptime = (seconds) => {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = seconds % 60;
    return `${days}d ${hours}h ${minutes}m ${remainingSeconds}s`;
  };

  const setUnavailable = (detail) => {
    indicator.dataset.state = "unavailable";
    statusHeading.textContent = "Status unavailable";
    statusDetail.textContent = detail;
    connection.textContent = "Unknown";
    uptime.textContent = "—";
    latency.textContent = "—";
    serverCount.textContent = "—";
  };

  const refreshStatus = async () => {
    refreshButton.disabled = true;
    if (!healthUrl) {
      setUnavailable("The live status endpoint is not configured.");
      lastChecked.textContent = "Status endpoint configuration is required.";
      refreshButton.disabled = false;
      return;
    }

    indicator.dataset.state = "checking";
    statusHeading.textContent = "Checking status…";
    statusDetail.textContent = "Connecting to Giant’s live status service.";
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch(healthUrl, {
        cache: "no-store",
        signal: controller.signal,
      });
      let result;
      try {
        result = await response.json();
      } catch {
        throw new Error("The status service returned an invalid response.");
      }
      if (!response.ok) {
        throw new Error(`The status service returned HTTP ${response.status}.`);
      }
      if (
        !result ||
        !["operational", "degraded"].includes(result.status) ||
        typeof result.botConnected !== "boolean" ||
        !Number.isSafeInteger(result.uptimeSeconds) ||
        result.uptimeSeconds < 0
      ) {
        throw new Error("The status service returned incomplete status data.");
      }

      const operational = result.status === "operational";
      indicator.dataset.state = operational ? "operational" : "degraded";
      statusHeading.textContent = operational ? "All systems operational" : "Bot reconnecting";
      statusDetail.textContent = operational
        ? `Giant is connected to Discord${result.version ? ` · Version ${result.version}` : ""}.`
        : "The status service is responding, but Giant is not currently connected to Discord.";
      connection.textContent = result.botConnected ? "Connected" : "Reconnecting";
      uptime.textContent = formatUptime(result.uptimeSeconds);
      latency.textContent =
        Number.isSafeInteger(result.latencyMs) && result.latencyMs >= 0
          ? `${result.latencyMs} ms`
          : "—";
      serverCount.textContent =
        Number.isSafeInteger(result.servers) && result.servers >= 0
          ? new Intl.NumberFormat().format(result.servers)
          : "—";
      lastChecked.textContent = `Last checked at ${new Intl.DateTimeFormat(undefined, {
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date())}.`;
    } catch (error) {
      console.error("Could not load Giant's live status:", error);
      setUnavailable(
        error instanceof Error && error.name === "AbortError"
          ? "The status service did not respond in time."
          : error instanceof Error
            ? error.message
            : "Could not reach Giant’s live status service.",
      );
      lastChecked.textContent = "The live check failed.";
    } finally {
      window.clearTimeout(timeout);
      refreshButton.disabled = false;
    }
  };

  refreshButton.addEventListener("click", refreshStatus);
  refreshStatus();
  window.setInterval(refreshStatus, 60_000);
})();

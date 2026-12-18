const CHART_ORIGIN = 'https://hpinilis10.github.io';
const CHART_PATHS = [
  '/Public-Sentiment-HQ/reports/graph-agent/charts/',
  '/Public-Sentiment-HQ/reports/chart-archive/'
];
export const CHART_FALLBACK_HEIGHT = 1040;

export function isArticleChart(source) {
  try {
    const url = new URL(source);
    return url.origin === CHART_ORIGIN && CHART_PATHS.some(prefix => url.pathname.startsWith(prefix));
  } catch {
    return false;
  }
}

// Serialize the same listener into native WordPress posts and the interactive reader.
export function chartResizeScript() {
  return `<script>
(function () {
  if (window.publicSentimentChartResize) return;
  window.publicSentimentChartResize = true;
  window.addEventListener('message', function (event) {
    if (event.origin !== ${JSON.stringify(CHART_ORIGIN)} || event.data?.type !== 'public-sentiment-chart-height') return;
    var height = event.data.height;
    if (!Number.isSafeInteger(height) || height < 100 || height > 6000) return;
    for (var frame of document.querySelectorAll('.pshq-chart-embed iframe, #fa-chart-fallback iframe')) {
      if (frame.contentWindow !== event.source) continue;
      var url = new URL(frame.src, location.href);
      if (url.origin === event.origin && ${JSON.stringify(CHART_PATHS)}.some(function (prefix) { return url.pathname.startsWith(prefix); })) {
        frame.style.height = height + 'px';
      }
      return;
    }
  });
})();
</script>`;
}

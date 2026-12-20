import { Injectable } from '@nestjs/common';

const LATENCY_BUCKETS = [
  0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10,
];

interface HistogramData {
  buckets: number[];
  sum: number;
  count: number;
}

@Injectable()
export class MetricsService {
  private readonly tenantLabel = process.env.METRICS_TENANT || 'impacta';
  private readonly requestTotals = new Map<string, number>();
  private readonly requestDurations = new Map<string, HistogramData>();

  recordHttpRequest(
    method: string,
    handler: string,
    status: number,
    durationSeconds: number,
  ): void {
    const safeMethod = method.toUpperCase();
    const safeHandler = handler || 'unknown';
    const counterKey = `${safeMethod}|${safeHandler}|${status}`;
    this.requestTotals.set(
      counterKey,
      (this.requestTotals.get(counterKey) ?? 0) + 1,
    );

    const histKey = `${safeMethod}|${safeHandler}`;
    let hist = this.requestDurations.get(histKey);
    if (!hist) {
      hist = {
        buckets: new Array(LATENCY_BUCKETS.length).fill(0),
        sum: 0,
        count: 0,
      };
      this.requestDurations.set(histKey, hist);
    }

    for (let i = 0; i < LATENCY_BUCKETS.length; i++) {
      if (durationSeconds <= LATENCY_BUCKETS[i]) {
        hist.buckets[i] += 1;
      }
    }
    hist.sum += durationSeconds;
    hist.count += 1;
  }

  private escapeLabelValue(value: string): string {
    return value
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/\n/g, '\\n');
  }

  getPrometheusMetrics(): string {
    const tenant = this.escapeLabelValue(this.tenantLabel);
    const lines: string[] = [
      '# HELP http_requests_total Total number of HTTP requests',
      '# TYPE http_requests_total counter',
    ];

    for (const [key, value] of this.requestTotals.entries()) {
      const [method, handler, status] = key.split('|');
      lines.push(
        `http_requests_total{method="${this.escapeLabelValue(method)}",handler="${this.escapeLabelValue(handler)}",status="${status}",tenant="${tenant}"} ${value}`,
      );
    }

    lines.push(
      '# HELP http_request_duration_seconds HTTP request duration in seconds',
      '# TYPE http_request_duration_seconds histogram',
    );

    for (const [key, hist] of this.requestDurations.entries()) {
      const [method, handler] = key.split('|');
      const m = this.escapeLabelValue(method);
      const h = this.escapeLabelValue(handler);

      for (let i = 0; i < LATENCY_BUCKETS.length; i++) {
        lines.push(
          `http_request_duration_seconds_bucket{method="${m}",handler="${h}",tenant="${tenant}",le="${LATENCY_BUCKETS[i]}"} ${hist.buckets[i]}`,
        );
      }
      lines.push(
        `http_request_duration_seconds_bucket{method="${m}",handler="${h}",tenant="${tenant}",le="+Inf"} ${hist.count}`,
      );
      lines.push(
        `http_request_duration_seconds_sum{method="${m}",handler="${h}",tenant="${tenant}"} ${hist.sum.toFixed(6)}`,
      );
      lines.push(
        `http_request_duration_seconds_count{method="${m}",handler="${h}",tenant="${tenant}"} ${hist.count}`,
      );
    }

    const mem = process.memoryUsage();
    lines.push(
      '# HELP process_uptime_seconds Process uptime in seconds',
      '# TYPE process_uptime_seconds gauge',
      `process_uptime_seconds{tenant="${tenant}"} ${process.uptime().toFixed(3)}`,
      '# HELP nodejs_memory_rss_bytes Resident set size in bytes',
      '# TYPE nodejs_memory_rss_bytes gauge',
      `nodejs_memory_rss_bytes{tenant="${tenant}"} ${mem.rss}`,
    );

    return `${lines.join('\n')}\n`;
  }
}

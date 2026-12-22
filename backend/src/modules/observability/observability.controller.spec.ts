import { ObservabilityController } from './observability.controller';
import { MetricsService } from './metrics.service';

describe('ObservabilityController', () => {
  let controller: ObservabilityController;
  let metricsService: MetricsService;

  beforeEach(() => {
    metricsService = new MetricsService();
    controller = new ObservabilityController(metricsService);
  });

  it('GET /health retorna esquema compatible con pinguinoseguro_web', () => {
    const res = controller.getHealth();
    expect(res.status).toBe('ok');
    expect(res.service).toBe('impacta-backend');
    expect(typeof res.timestamp).toBe('string');
    expect(Number.isNaN(Date.parse(res.timestamp))).toBe(false);
  });

  it('GET /metrics expone series Prometheus mínimas sin etiqueta tenant', () => {
    metricsService.recordHttpRequest('GET', '/health', 200, 0.012);
    const body = controller.getMetrics();
    expect(body).toContain(
      'http_requests_total{method="GET",handler="/health",status="200"} 1',
    );
    expect(body).toContain(
      'http_request_duration_seconds_bucket{method="GET",handler="/health",le="0.025"} 1',
    );
    expect(body).toContain('process_uptime_seconds ');
    expect(body).toContain('nodejs_memory_rss_bytes ');
    expect(body).not.toContain('tenant=');
    expect(body).not.toContain('impacta');
  });
});

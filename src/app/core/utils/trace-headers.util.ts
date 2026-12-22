function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

/**
 * Generates W3C Trace Context headers (traceparent + X-Trace-Id) per outbound request
 * so logs across all Formix microservices and downstream MCP/gRPC/RabbitMQ hops correlate.
 */
export function createTraceHeaders(): Record<string, string> {
  const traceId = randomHex(16); // 32-hex W3C trace_id
  const spanId = randomHex(8);   // 16-hex W3C span_id
  return {
    'X-Trace-Id': traceId,
    traceparent: `00-${traceId}-${spanId}-01`,
  };
}

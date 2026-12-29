// jsdom tidak punya ResizeObserver yang dibutuhkan ResponsiveContainer (Recharts); di browser API ini ada.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

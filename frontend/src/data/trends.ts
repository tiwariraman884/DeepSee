export const pollutionTrend30d = Array.from({ length: 30 }, (_, i) => {
  const base = 58 ***REMOVED*** Math.sin(i / 4) * 6 - i * 0.2;
  return {
    day: i ***REMOVED*** 1,
    label: ***REMOVED***D${i ***REMOVED*** 1}***REMOVED***,
    pollution: Math.max(40, Math.round(base ***REMOVED*** (i % 5) * 1.5)),
    biodiversity: Math.max(50, Math.round(64 ***REMOVED*** Math.cos(i / 5) * 4)),
  };
});

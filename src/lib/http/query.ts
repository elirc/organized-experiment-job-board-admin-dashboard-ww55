export function searchParamsToObject(url: string): Record<string, string> {
  const params = new URL(url).searchParams;
  return Array.from(params.entries()).reduce<Record<string, string>>((acc, [key, value]) => {
    if (value !== "") {
      acc[key] = value;
    }

    return acc;
  }, {});
}

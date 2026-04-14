const API_BASE = "http://localhost:8080";

export async function listOrders(status?: string) {
  const token = localStorage.getItem("access_token");

  const url = new URL(`${API_BASE}/admin/orders`);
  if (status) {
    url.searchParams.set("status", status);
  }

  const res = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    throw new Error("Failed to fetch orders");
  }

  const json = await res.json();
  return json.data;
}
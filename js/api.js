import { CONFIG } from "./config.js";

function getStoredApiKey() {
  return localStorage.getItem(CONFIG.STORAGE_API_KEY) || "";
}

export function setApiKey(apiKey) {
  localStorage.setItem(CONFIG.STORAGE_API_KEY, apiKey.trim());
}

export function getApiKey() {
  return getStoredApiKey();
}

function buildUrl(path, params = {}) {
  const url = new URL(CONFIG.API_BASE_URL + path);
  const apiKey = getStoredApiKey();
  if (apiKey) url.searchParams.set("api_key", apiKey);

  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null || v === "") return;
    url.searchParams.set(k, String(v));
  });

  return url.toString();
}

async function parseErrorResponse(res) {
  try {
    const data = await res.json();
    if (typeof data === "string") return data;
    if (data && data.error) return data.error;
    return JSON.stringify(data);
  } catch (e) {
    try {
      return await res.text();
    } catch (e2) {
      return `HTTP ${res.status}`;
    }
  }
}

async function request(path, { method = "GET", body = undefined } = {}) {
  const url = buildUrl(path);
  const opts = { method, headers: {} };

  if (body !== undefined) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }

  const res = await fetch(url, opts);
  if (!res.ok) {
    const msg = await parseErrorResponse(res);
    throw new Error(msg);
  }
  // Некоторые DELETE могут возвращать JSON, некоторые — пустоту
  try {
    return await res.json();
  } catch (e) {
    return null;
  }
}

export function apiHasKey() {
  return Boolean(getStoredApiKey());
}

export async function getCourses() {
  return request("/api/courses");
}

export async function getTutors() {
  return request("/api/tutors");
}

export async function getOrders() {
  return request("/api/orders");
}

export async function getOrderById(id) {
  return request(`/api/orders/${id}`);
}

export async function createOrder(order) {
  return request("/api/orders", { method: "POST", body: order });
}

export async function updateOrder(id, patch) {
  return request(`/api/orders/${id}`, { method: "PUT", body: patch });
}

export async function deleteOrder(id) {
  return request(`/api/orders/${id}`, { method: "DELETE" });
}

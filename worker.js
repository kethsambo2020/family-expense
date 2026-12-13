/* =========================================================================
   family-expense Worker
   - Serves the static app (public/index.html) via env.ASSETS
   - Handles /api/users, /api/entries, /api/categories, /api/savings, /api/budget_plans against D1 (env.DB)
   ========================================================================= */

function json(data, init = {}) {
  return new Response(JSON.stringify(data), {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
}
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        return await handleApi(request, env, url);
      } catch (err) {
        return json({ error: String(err) }, { status: 500 });
      }
    }
    return env.ASSETS.fetch(request);
  },
};

async function handleApi(request, env, url) {
  const parts = url.pathname.split("/").filter(Boolean); // ["api", "users", ":id?"]
  const resource = parts[1];
  const id = parts[2];
  const method = request.method;

  if (resource === "users") {
    if (!id) {
      if (method === "GET") return listUsers(env);
      if (method === "POST") return createUser(request, env);
    } else {
      if (method === "PUT") return updateUser(request, env, id);
      if (method === "DELETE") return deleteUser(env, id);
    }
  }

  if (resource === "entries") {
    if (!id) {
      if (method === "GET") return listEntries(env);
      if (method === "POST") return createEntry(request, env);
    } else {
      if (method === "PUT") return updateEntry(request, env, id);
      if (method === "DELETE") return deleteEntry(env, id);
    }
  }

  if (resource === "categories") {
    if (!id) {
      if (method === "GET") return listCategories(env);
      if (method === "POST") return createCategory(request, env);
    } else {
      if (method === "PUT") return updateCategory(request, env, id);
      if (method === "DELETE") return deleteCategory(env, id);
    }
  }

  if (resource === "savings") {
    if (!id) {
      if (method === "GET") return listSavings(env);
      if (method === "POST") return createSavings(request, env);
    } else {
      if (method === "PUT") return updateSavings(request, env, id);
      if (method === "DELETE") return deleteSavings(env, id);
    }
  }

  if (resource === "budget_plans") {
    if (!id) {
      if (method === "GET") return listBudgetPlans(env);
      if (method === "POST") return saveBudgetPlans(request, env);
    }
  }

  return json({ error: "not found" }, { status: 404 });
}

/* ---- users ---- */
async function listUsers(env) {
  const { results } = await env.DB.prepare(
    "SELECT id, username, password, name, role, created_at AS createdAt FROM users ORDER BY created_at ASC"
  ).all();
  return json(results);
}
async function createUser(request, env) {
  const data = await request.json();
  if (!data.username || !data.password || !data.role) {
    return json({ error: "missing fields" }, { status: 400 });
  }
  const id = uid();
  const createdAt = Date.now();
  try {
    await env.DB.prepare(
      "INSERT INTO users (id, username, password, name, role, created_at) VALUES (?,?,?,?,?,?)"
    ).bind(id, data.username, data.password, data.name || data.username, data.role, createdAt).run();
  } catch (e) {
    return json({ error: "username already taken" }, { status: 409 });
  }
  return json({ id, username: data.username, name: data.name || data.username, role: data.role, createdAt });
}
async function updateUser(request, env, id) {
  const data = await request.json();
  const fields = [];
  const values = [];
  if (data.username !== undefined) { fields.push("username = ?"); values.push(data.username); }
  if (data.name !== undefined) { fields.push("name = ?"); values.push(data.name); }
  if (data.role !== undefined) { fields.push("role = ?"); values.push(data.role); }
  if (data.password) { fields.push("password = ?"); values.push(data.password); }
  if (fields.length === 0) return json({ ok: true });
  values.push(id);
  await env.DB.prepare(`UPDATE users SET ${fields.join(", ")} WHERE id = ?`).bind(...values).run();
  return json({ ok: true });
}
async function deleteUser(env, id) {
  await env.DB.prepare("DELETE FROM users WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

/* ---- entries ---- */
async function listEntries(env) {
  const { results } = await env.DB.prepare(
    `SELECT id, type, amount, currency, category, date, member, note,
            created_by_name AS createdByName, created_by_user_id AS createdByUserId,
            created_at AS createdAt
     FROM entries ORDER BY created_at DESC`
  ).all();
  return json(results);
}
async function createEntry(request, env) {
  const data = await request.json();
  if (!data.type || !data.amount || !data.currency || !data.category || !data.date) {
    return json({ error: "missing fields" }, { status: 400 });
  }
  const id = uid();
  const createdAt = Date.now();
  await env.DB.prepare(
    `INSERT INTO entries (id, type, amount, currency, category, date, member, note, created_by_name, created_by_user_id, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`
  ).bind(
    id, data.type, data.amount, data.currency, data.category, data.date,
    data.member || "", data.note || "", data.createdByName || "", data.createdByUserId || "", createdAt
  ).run();
  return json({ id, ...data, createdAt });
}
async function updateEntry(request, env, id) {
  const data = await request.json();
  const allowed = ["type", "amount", "currency", "category", "date", "member", "note"];
  const fields = [];
  const values = [];
  for (const k of allowed) {
    if (data[k] !== undefined) { fields.push(`${k} = ?`); values.push(data[k]); }
  }
  if (fields.length === 0) return json({ ok: true });
  values.push(id);
  await env.DB.prepare(`UPDATE entries SET ${fields.join(", ")} WHERE id = ?`).bind(...values).run();
  return json({ ok: true });
}
async function deleteEntry(env, id) {
  await env.DB.prepare("DELETE FROM entries WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

/* ---- categories ---- */
async function listCategories(env) {
  const { results } = await env.DB.prepare("SELECT id, icon, en, kh, color FROM categories").all();
  return json(results);
}
async function createCategory(request, env) {
  const data = await request.json();
  if (!data.id || !data.en) return json({ error: "missing fields" }, { status: 400 });
  await env.DB.prepare(
    "INSERT OR REPLACE INTO categories (id, icon, en, kh, color) VALUES (?,?,?,?,?)"
  ).bind(data.id, data.icon || "🏷️", data.en, data.kh || data.en, data.color || "#7A6A4A").run();
  return json(data);
}
async function updateCategory(request, env, id) {
  const data = await request.json();
  const fields = [];
  const values = [];
  if (data.icon !== undefined) { fields.push("icon = ?"); values.push(data.icon); }
  if (data.en !== undefined) { fields.push("en = ?"); values.push(data.en); }
  if (data.kh !== undefined) { fields.push("kh = ?"); values.push(data.kh); }
  if (data.color !== undefined) { fields.push("color = ?"); values.push(data.color); }
  if (fields.length === 0) return json({ ok: true });
  values.push(id);
  await env.DB.prepare(`UPDATE categories SET ${fields.join(", ")} WHERE id = ?`).bind(...values).run();
  return json({ ok: true });
}
async function deleteCategory(env, id) {
  await env.DB.prepare("DELETE FROM categories WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

/* ---- savings goals ---- */
async function listSavings(env) {
  const { results } = await env.DB.prepare(
    `SELECT id, name, icon, target_amount AS targetAmount, current_amount AS currentAmount,
            deadline, note, created_by_name AS createdByName, created_by_user_id AS createdByUserId,
            created_at AS createdAt
     FROM savings ORDER BY created_at ASC`
  ).all();
  return json(results);
}
async function createSavings(request, env) {
  const data = await request.json();
  if (!data.name || data.targetAmount === undefined) {
    return json({ error: "missing fields" }, { status: 400 });
  }
  const id = uid();
  const createdAt = Date.now();
  await env.DB.prepare(
    `INSERT INTO savings (id, name, icon, target_amount, current_amount, deadline, note, created_by_name, created_by_user_id, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?)`
  ).bind(
    id, data.name, data.icon || "🐷", data.targetAmount, data.currentAmount || 0,
    data.deadline || "", data.note || "", data.createdByName || "", data.createdByUserId || "", createdAt
  ).run();
  return json({ id, ...data, createdAt });
}
async function updateSavings(request, env, id) {
  const data = await request.json();
  const map = { name: "name", icon: "icon", targetAmount: "target_amount", currentAmount: "current_amount", deadline: "deadline", note: "note" };
  const fields = [];
  const values = [];
  for (const k in map) {
    if (data[k] !== undefined) { fields.push(`${map[k]} = ?`); values.push(data[k]); }
  }
  if (fields.length === 0) return json({ ok: true });
  values.push(id);
  await env.DB.prepare(`UPDATE savings SET ${fields.join(", ")} WHERE id = ?`).bind(...values).run();
  return json({ ok: true });
}
async function deleteSavings(env, id) {
  await env.DB.prepare("DELETE FROM savings WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

/* ---- budget plans ----
   Each row sets the monthly plan amount of one budget line (item_key) from the month
   effective_from ("YYYY-MM") onwards. The plan for a month is the latest row whose
   effective_from is on or before that month; earlier months keep their old amounts. */
async function listBudgetPlans(env) {
  const { results } = await env.DB.prepare(
    `SELECT id, item_key AS itemKey, amount, effective_from AS effectiveFrom,
            updated_by AS updatedBy, created_at AS createdAt
     FROM budget_plans ORDER BY effective_from ASC, id ASC`
  ).all();
  return json(results);
}
async function saveBudgetPlans(request, env) {
  const data = await request.json();
  const from = String(data.effectiveFrom || "");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(from)) {
    return json({ error: "invalid effectiveFrom (use YYYY-MM)" }, { status: 400 });
  }
  const items = Array.isArray(data.items) ? data.items : [];
  if (items.length === 0 || items.length > 60) {
    return json({ error: "items required" }, { status: 400 });
  }
  const createdAt = Date.now();
  const updatedBy = String(data.updatedBy || "").slice(0, 80);
  const statements = [];
  for (const it of items) {
    const key = String(it.itemKey || "");
    const amount = Number(it.amount);
    if (!key || key.length > 80 || !Number.isFinite(amount) || amount < 0) {
      return json({ error: "invalid item" }, { status: 400 });
    }
    statements.push(
      env.DB.prepare(
        `INSERT INTO budget_plans (item_key, amount, effective_from, updated_by, created_at)
         VALUES (?,?,?,?,?)
         ON CONFLICT(item_key, effective_from)
         DO UPDATE SET amount = excluded.amount, updated_by = excluded.updated_by, created_at = excluded.created_at`
      ).bind(key, amount, from, updatedBy, createdAt)
    );
  }
  await env.DB.batch(statements);
  return json({ ok: true, saved: statements.length });
}

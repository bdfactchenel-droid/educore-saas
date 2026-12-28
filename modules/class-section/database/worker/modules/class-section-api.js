export async function handleClassSection(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  const db = env.DB;

  const json = (data, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: {
        "Content-Type": "application/json"
      }
    });

  // GET ALL CLASSES
  if (path === "/api/classes" && method === "GET") {
    const result = await db.prepare(
      "SELECT * FROM classes ORDER BY id DESC"
    ).all();

    return json(result.results);
  }

  // ADD CLASS
  if (path === "/api/classes" && method === "POST") {
    const body = await request.json();
    const name = String(body.name || "").trim();

    if (!name) {
      return json({ error: "Class name required" }, 400);
    }

    try {
      const result = await db.prepare(
        "INSERT INTO classes (name) VALUES (?)"
      ).bind(name).run();

      return json({
        success: true,
        id: result.meta.last_row_id
      });
    } catch {
      return json({ error: "Class already exists" }, 409);
    }
  }

  // EDIT CLASS
  const classMatch = path.match(/^\/api\/classes\/(\d+)$/);

  if (classMatch) {
    const id = Number(classMatch[1]);

    if (method === "PUT") {
      const body = await request.json();
      const name = String(body.name || "").trim();

      if (!name) {
        return json({ error: "Class name required" }, 400);
      }

      try {
        const result = await db.prepare(
          "UPDATE classes SET name = ? WHERE id = ?"
        ).bind(name, id).run();

        return json({
          success: true,
          changes: result.meta.changes
        });
      } catch {
        return json({ error: "Update failed" }, 409);
      }
    }

    // DELETE CLASS
    if (method === "DELETE") {
      await db.prepare(
        "DELETE FROM sections WHERE class_id = ?"
      ).bind(id).run();

      const result = await db.prepare(
        "DELETE FROM classes WHERE id = ?"
      ).bind(id).run();

      return json({
        success: true,
        changes: result.meta.changes
      });
    }
  }

  // GET / ADD SECTIONS
  const sectionMatch = path.match(
    /^\/api\/classes\/(\d+)\/sections$/
  );

  if (sectionMatch) {
    const classId = Number(sectionMatch[1]);

    if (method === "GET") {
      const result = await db.prepare(
        "SELECT * FROM sections WHERE class_id = ? ORDER BY id"
      ).bind(classId).all();

      return json(result.results);
    }

    if (method === "POST") {
      const body = await request.json();
      const name = String(body.name || "").trim();

      if (!name) {
        return json({ error: "Section name required" }, 400);
      }

      const parent = await db.prepare(
        "SELECT id FROM classes WHERE id = ?"
      ).bind(classId).first();

      if (!parent) {
        return json({ error: "Class not found" }, 404);
      }

      try {
        const result = await db.prepare(
          "INSERT INTO sections (class_id, name) VALUES (?, ?)"
        ).bind(classId, name).run();

        return json({
          success: true,
          id: result.meta.last_row_id
        });
      } catch {
        return json({ error: "Section already exists" }, 409);
      }
    }
  }

  // EDIT / DELETE SECTION
  const sectionIdMatch = path.match(/^\/api\/sections\/(\d+)$/);

  if (sectionIdMatch) {
    const id = Number(sectionIdMatch[1]);

    if (method === "PUT") {
      const body = await request.json();
      const name = String(body.name || "").trim();

      if (!name) {
        return json({ error: "Section name required" }, 400);
      }

      try {
        const result = await db.prepare(
          "UPDATE sections SET name = ? WHERE id = ?"
        ).bind(name, id).run();

        return json({
          success: true,
          changes: result.meta.changes
        });
      } catch {
        return json({ error: "Update failed" }, 409);
      }
    }

    if (method === "DELETE") {
      const result = await db.prepare(
        "DELETE FROM sections WHERE id = ?"
      ).bind(id).run();

      return json({
        success: true,
        changes: result.meta.changes
      });
    }
  }

  return null;
}

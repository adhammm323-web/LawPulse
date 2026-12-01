/* Consistent success responses:
   { success: true, message, data }               single item
   { success: true, message, data, meta }         collection with pagination */
"use strict";

function ok(res, data = null, message = "Operation completed successfully.", status = 200) {
  return res.status(status).json({ success: true, message, data });
}

function created(res, data, message = "Created successfully.") {
  return ok(res, data, message, 201);
}

function paginated(res, items, meta, message = "Operation completed successfully.") {
  return res.status(200).json({ success: true, message, data: items, meta });
}

function noContent(res) {
  return res.status(204).end();
}

module.exports = { ok, created, paginated, noContent };

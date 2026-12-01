"use strict";

const { z } = require("zod");
const { fullName, phone } = require("../../validators/common");

const updateProfileBody = z
  .object({
    fullName: fullName.optional(),
    phone: phone.optional(),
    city: z.string().trim().max(80).nullable().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, { message: "Send at least one field to update." });

module.exports = { updateProfileBody };

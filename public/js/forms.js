/* ==========================================================================
   Law Pulse — forms.js  (5 من 13)
   الفورمات: التحقق من الخانات وإرسالها للـ API (الحجز، الشكوى، التواصل، تحديث القضية).
   الملفات بتتحمّل بالترتيب ده من index.html، وكلها بتشارك نفس المتغيرات والدوال.
   ========================================================================== */
"use strict";

/* ==========================================================================
   7. Forms: validation + submit to the API
   ========================================================================== */
const namePattern = /^[\p{L}\s.'-]+$/u;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** يربط كل فورم بقواعد التحقق وبالـ API بتاعه (الحجز، الشكوى، التواصل، تحديث القضية). */
function setupForms() {
  attachValidation(
    "consultationForm",
    {
      consultationName: {
        required: true,
        minLength: 3,
        pattern: namePattern,
        messages: { required: "Full name is required.", minLength: "Please enter at least 3 characters.", pattern: "Please enter a valid name." },
      },
      consultationIssue: { required: true, messages: { required: "Please select an issue type." } },
      consultationSubject: {
        required: true,
        minLength: 5,
        maxLength: 120,
        messages: {
          required: "Please add a short subject.",
          minLength: "Subject must be at least 5 characters.",
          maxLength: "Subject must be 120 characters or fewer.",
        },
      },
      consultationDate: {
        required: true,
        futureDate: true,
        messages: { required: "Please select a consultation date.", futureDate: "The consultation date cannot be in the past." },
      },
      consultationTime: { required: true, messages: { required: "Please select a consultation time." } },
      consultationDescription: {
        required: true,
        minLength: 20,
        maxLength: 500,
        messages: {
          required: "Please describe your case.",
          minLength: "Please provide at least 20 characters.",
          maxLength: "Description must be 500 characters or fewer.",
        },
      },
    },
    {
      async onSubmit(data) {
        if (!selectedLawyer) throw new Error("Please choose a lawyer from Find Lawyer first.");
        const files = [...$("#consultationFiles").files];
        if (files.length > 3) throw new Error("Attach at most 3 files.");
        const c = await Api.post("/clients/consultations", {
          lawyerId: selectedLawyer,
          issueType: data.issueType,
          subject: data.subject,
          requestedStart: cairoToIso(data.date, data.time),
          mode: data.mode,
          description: data.description,
        });
        // The request is saved; files are attached to it one by one. A failed file does not undo the request.
        const failed = [];
        for (const file of files) {
          const form = new FormData();
          form.append("file", file);
          form.append("consultationId", String(c.id));
          try {
            await Api.upload("/clients/documents", form);
          } catch (err) {
            failed.push(file.name + " (" + err.message + ")");
          }
        }
        $("#consultationFiles").value = "";
        const sent = "Your request was sent to " + c.lawyer.fullName + ". You will be notified when they answer.";
        if (failed.length)
          return {
            title: "Request Sent",
            text: sent + " These files could not be attached: " + failed.join(", ") + ". You can upload them from your dashboard.",
          };
        return { title: "Request Sent", text: sent + (files.length ? " " + files.length + " file(s) attached." : "") };
      },
      afterSuccess() {
        if (session) $("#consultationName").value = session.name;
        navigate("dashboard");
      },
    },
  );

  attachValidation(
    "complaintForm",
    {
      complaintSubject: {
        required: true,
        minLength: 5,
        maxLength: 100,
        messages: {
          required: "Subject is required.",
          minLength: "Subject must be at least 5 characters.",
          maxLength: "Subject must be 100 characters or fewer.",
        },
      },
      complaintCategory: { required: true, messages: { required: "Please select a category." } },
      complaintDetails: {
        required: true,
        minLength: 20,
        maxLength: 600,
        messages: {
          required: "Please add complaint or suggestion details.",
          minLength: "Please provide at least 20 characters.",
          maxLength: "Details must be 600 characters or fewer.",
        },
      },
    },
    {
      async onSubmit(data) {
        const complaint = await Api.post("/complaints", data);
        return { title: "Submitted", text: "Your reference number is " + complaint.ref + "." };
      },
      afterSuccess: loadClientComplaints,
    },
  );

  attachValidation(
    "contactForm",
    {
      contactName: {
        required: true,
        minLength: 3,
        pattern: namePattern,
        messages: { required: "Full name is required.", minLength: "Please enter at least 3 characters.", pattern: "Please enter a valid name." },
      },
      contactEmail: {
        required: true,
        pattern: emailPattern,
        messages: { required: "Email address is required.", pattern: "Please enter a valid email address." },
      },
      contactMessage: {
        required: true,
        minLength: 10,
        maxLength: 500,
        messages: {
          required: "Message is required.",
          minLength: "Message must be at least 10 characters.",
          maxLength: "Message must be 500 characters or fewer.",
        },
      },
    },
    {
      async onSubmit(data) {
        await Api.post("/contact", { fullName: data.fullName, email: data.email, message: data.message });
        return { title: "Message Sent", text: "The support team will reply by email." };
      },
      afterSuccess() {
        if (!session) return;
        $("#contactName").value = session.name;
        $("#contactEmail").value = session.user.email || "";
      },
    },
  );

  attachValidation(
    "caseUpdateForm",
    {
      caseSelect: { required: true, messages: { required: "Please select a case." } },
      caseNotes: {
        required: true,
        minLength: 10,
        maxLength: 600,
        messages: {
          required: "Case notes are required.",
          minLength: "Please add at least 10 characters.",
          maxLength: "Case notes must be 600 characters or fewer.",
        },
      },
      nextAppointment: { futureDateTime: true, messages: { futureDateTime: "The next appointment must be in the future." } },
    },
    {
      async onSubmit(data) {
        const body = { note: data.caseNotes };
        if (data.nextAppointment) {
          const [date, time] = data.nextAppointment.split("T");
          body.nextAppointment = { startsAt: cairoToIso(date, time.slice(0, 5)) };
        }
        await Api.post("/lawyers/cases/" + encodeURIComponent(data.caseId) + "/updates", body);
        return { title: "Saved", text: body.nextAppointment ? "The case update and the new appointment were saved." : "The case update was saved." };
      },
      afterSuccess: loadLawyerSchedule,
    },
  );
}

/**
 * يربط فورم بقواعد تحقق، ولما يبقى سليم يشغّل onSubmit ويعرض النتيجة.
 * @param {string} formId
 * @param {Object} rules  لكل خانة: required / minLength / pattern ...
 * @param {{onSubmit: Function, afterSuccess?: Function}} handlers
 */
function attachValidation(formId, rules, handlers) {
  const form = document.getElementById(formId);
  if (!form) return;
  form.setAttribute("novalidate", "novalidate");

  Object.keys(rules).forEach((fieldId) => {
    const field = document.getElementById(fieldId);
    if (!field) return;
    const eventName = field.tagName === "SELECT" || ["date", "time", "datetime-local"].includes(field.type) ? "change" : "input";
    field.addEventListener(eventName, () => validateField(field, rules[fieldId]));
    field.addEventListener("blur", () => validateField(field, rules[fieldId]));
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    let firstInvalidField = null;
    Object.keys(rules).forEach((fieldId) => {
      const field = document.getElementById(fieldId);
      if (field && !validateField(field, rules[fieldId]) && !firstInvalidField) firstInvalidField = field;
    });
    if (firstInvalidField) return firstInvalidField.focus();

    const button = form.querySelector("[type='submit']");
    const data = Object.fromEntries(new FormData(form));
    try {
      const result = await withBusy(button, () => {
        button.textContent = "Sending…";
        return handlers.onSubmit(data);
      });
      form.reset();
      clearFormValidation(form);
      alertSuccess(result.title, result.text);
      if (handlers.afterSuccess) handlers.afterSuccess();
    } catch (err) {
      alertError(err, "Could not submit");
    }
  });
}

/** يتحقق من خانة واحدة ويرجّع رسالة الخطأ أو "". */
function validateField(field, rule) {
  const value = field.value.trim();
  const messages = rule.messages || {};
  let message = "";

  if (rule.required && !value) message = messages.required || "This field is required.";
  else if (rule.minLength && value.length < rule.minLength) message = messages.minLength;
  else if (rule.maxLength && value.length > rule.maxLength) message = messages.maxLength;
  else if (rule.pattern && value && !rule.pattern.test(value)) message = messages.pattern;
  else if (rule.futureDate && value && isPastDate(value)) message = messages.futureDate;
  else if (rule.futureDateTime && value && isPastDateTime(value)) message = messages.futureDateTime;

  setFieldState(field, message);
  return !message;
}

function setFieldState(field, message) {
  let feedback = field.parentElement.querySelector(".invalid-feedback");
  if (!feedback) {
    feedback = document.createElement("div");
    feedback.className = "invalid-feedback";
    feedback.id = (field.id || field.name) + "-error";
    field.insertAdjacentElement("afterend", feedback);
    field.setAttribute("aria-describedby", feedback.id);
  }
  field.classList.toggle("is-invalid", Boolean(message));
  field.setAttribute("aria-invalid", String(Boolean(message)));
  if (message) field.classList.remove("is-valid");
  else if (field.value.trim()) field.classList.add("is-valid");
  feedback.textContent = message || "";
}

function clearFormValidation(form) {
  form.querySelectorAll(".is-invalid, .is-valid").forEach((field) => {
    field.classList.remove("is-invalid", "is-valid");
    field.removeAttribute("aria-invalid");
  });
  form.querySelectorAll(".invalid-feedback").forEach((feedback) => (feedback.textContent = ""));
}

function isPastDate(value) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return new Date(value + "T00:00:00") < today;
}
function isPastDateTime(value) {
  return new Date(value).getTime() <= Date.now();
}

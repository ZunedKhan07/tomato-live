export const notFound = (req, res) =>
  res
    .status(404)
    .json({ error: { code: "NOT_FOUND", message: "Route not found" } });

export const errorHandler = (err, req, res, next) => {
  let { status = 500, code = "INTERNAL_ERROR", message, details } = err;

  if (err.type === "entity.parse.failed") {
    [status, code, message] = [400, "INVALID_JSON", "Invalid JSON body"];
  }
  if (err instanceof SyntaxError && !err.type) {
    [status, code, message] = [400, "INVALID_JSON", "Invalid JSON body"];
  }
  if (err.name === "ZodError") {
    [status, code, message] = [400, "VALIDATION_ERROR", "Invalid input"];
  }
  if (err.code === 11000) {
    [status, code, message] = [409, "DUPLICATE", "Already exists"];
  }
  if (err.name === "CastError") {
    [status, code, message] = [400, "INVALID_ID", "Invalid id"];
  }

  if (status >= 500) {
    console.error(err);
    message = "Something went wrong"; // Mask internal error details
  }

  res.status(status).json({ error: { code, message, details } });
};

export const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me";

// Duración del token. Puedes ajustar en .env con JWT_EXPIRATION (ej: "8h", "1d").
export const JWT_EXPIRATION = process.env.JWT_EXPIRATION || "8h";


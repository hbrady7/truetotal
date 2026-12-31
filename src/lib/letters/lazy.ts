/**
 * The one place the letter PDF and report code are loaded from. The bundler
 * makes a separate loader for each place a module is imported, so using these
 * everywhere lets the offline warm-up fetch exactly what the buttons need.
 */
export const loadPdf = () => import("./pdf");
export const loadReport = () => import("./report");

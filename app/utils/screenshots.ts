// Raise the number whenever a file in public/screenshots changes, so browsers do not keep the old one.
export const screenshot = (name: string) => `/screenshots/${name}.png?v=2`

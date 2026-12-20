declare module "languagedetect/lib/ISO639" {
  interface ISO639 {
    getCode2(lang: string): string | null;
    getCode3(lang: string): string | null;
    getName2(code: string): string | null;
    getName3(code: string): string | null;
  }
  const ISO639: ISO639;
  export default ISO639;
}

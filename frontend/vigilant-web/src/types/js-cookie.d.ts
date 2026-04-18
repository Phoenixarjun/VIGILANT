declare module 'js-cookie' {
  interface Cookies {
    get(name: string): string | undefined;
    get(): Record<string, string>;
    set(name: string, value: string, options?: Cookies.CookieAttributes): void;
    remove(name: string, options?: Cookies.CookieAttributes): void;
  }

  namespace Cookies {
    interface CookieAttributes {
      expires?: number | Date;
      path?: string;
      domain?: string;
      secure?: boolean;
      sameSite?: 'strict' | 'lax' | 'none';
    }
  }

  const Cookies: Cookies;
  export = Cookies;
}
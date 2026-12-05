export type Constructor<A extends unknown[] = any[], I = object> = new (
  ...args: A
) => I;

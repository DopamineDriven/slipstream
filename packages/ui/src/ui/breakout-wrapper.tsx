import type { ReactNode } from "react";

export function BreakoutWrapper({ children }: { children: ReactNode }) {
  return (
    <div className="aic:w-full">
      <div className="aic:relative aic:w-full aic:sm:static aic:sm:mx-0 aic:sm:w-full aic:sm:max-w-full">
        {children}
      </div>
    </div>
  );
}

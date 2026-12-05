import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: React.ComponentPropsWithRef<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("aic:bg-accent aic:animate-pulse aic:rounded-md", className)}
      {...props}
    />
  );
}

export { Skeleton };

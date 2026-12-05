import type { VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva } from "class-variance-authority";

const baseBadgeVariants = cva(
  "aic:group/badge aic:inline-flex aic:h-5 aic:w-fit aic:shrink-0 aic:items-center aic:justify-center aic:gap-1 aic:overflow-hidden aic:rounded-4xl aic:border aic:border-transparent aic:px-2 aic:py-0.5 aic:text-xs aic:font-medium aic:whitespace-nowrap aic:transition-all aic:focus-visible:border-ring aic:focus-visible:ring-[3px] aic:focus-visible:ring-ring/50 aic:has-data-[icon=inline-end]:pr-1.5 aic:has-data-[icon=inline-start]:pl-1.5 aic:aria-invalid:border-destructive aic:aria-invalid:ring-destructive/20 aic:dark:aria-invalid:ring-destructive/40 aic:[&>svg]:pointer-events-none aic:[&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "aic:bg-primary aic:text-primary-foreground aic:[a]:hover:bg-primary/80",
        secondary:
          "aic:bg-secondary aic:text-secondary-foreground aic:[a]:hover:bg-secondary/80",
        destructive:
          "aic:bg-destructive/10 aic:text-destructive aic:focus-visible:ring-destructive/20 aic:dark:bg-destructive/20 aic:dark:focus-visible:ring-destructive/40 aic:[a]:hover:bg-destructive/20",
        outline:
          "aic:border-border aic:text-foreground aic:[a]:hover:bg-muted aic:[a]:hover:text-muted-foreground",
        ghost:
          "aic:hover:bg-muted aic:hover:text-muted-foreground aic:dark:hover:bg-muted/50",
        link: "aic:text-primary aic:underline-offset-4 aic:hover:underline"
      }
    },
    defaultVariants: {
      variant: "default"
    }
  }
);

function BaseBadge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof baseBadgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(baseBadgeVariants({ variant }), className)
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant
    }
  });
}

export { BaseBadge, baseBadgeVariants };

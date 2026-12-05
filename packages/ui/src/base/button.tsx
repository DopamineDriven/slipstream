import type { VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva } from "class-variance-authority";

const baseButtonVariants = cva(
  "aic:group/button aic:inline-flex aic:shrink-0 aic:items-center aic:justify-center aic:rounded-lg aic:border aic:border-transparent aic:bg-clip-padding aic:text-sm aic:font-medium aic:whitespace-nowrap aic:transition-all aic:outline-none aic:select-none aic:focus-visible:border-ring aic:focus-visible:ring-3 aic:focus-visible:ring-ring/50 aic:active:not-aria-[haspopup]:translate-y-px aic:disabled:pointer-events-none aic:disabled:opacity-50 aic:aria-invalid:border-destructive aic:aria-invalid:ring-3 aic:aria-invalid:ring-destructive/20 aic:dark:aria-invalid:border-destructive/50 aic:dark:aria-invalid:ring-destructive/40 aic:svg:pointer-events-none aic:svg:shrink-0 aic:svg:not-[[class*='size-']]:size-4",
  {
    variants: {
      variant: {
        default: "aic:bg-primary aic:text-primary-foreground aic:[a]:hover:bg-primary/80",
        outline:
          "aic:border-border aic:bg-background aic:hover:bg-muted aic:hover:text-foreground aic:aria-expanded:bg-muted aic:aria-expanded:text-foreground aic:dark:border-input aic:dark:bg-input/30 aic:dark:hover:bg-input/50",
        secondary:
          "aic:bg-secondary aic:text-secondary-foreground aic:hover:bg-secondary/80 aic:aria-expanded:bg-secondary aic:aria-expanded:text-secondary-foreground",
        ghost:
          "aic:hover:bg-muted aic:hover:text-foreground aic:aria-expanded:bg-muted aic:aria-expanded:text-foreground aic:dark:hover:bg-muted/50",
        destructive:
          "aic:bg-destructive/10 aic:text-destructive aic:hover:bg-destructive/20 aic:focus-visible:border-destructive/40 aic:focus-visible:ring-destructive/20 aic:dark:bg-destructive/20 aic:dark:hover:bg-destructive/30 aic:dark:focus-visible:ring-destructive/40",
        link: "aic:text-primary aic:underline-offset-4 aic:hover:underline"
      },
      size: {
        default:
          "aic:h-8 aic:gap-1.5 aic:px-2.5 aic:has-data-[icon=inline-end]:pr-2 aic:has-data-[icon=inline-start]:pl-2",
        xs: "aic:h-6 aic:gap-1 aic:rounded-[min(var(--aic-radius-md),10px)] aic:px-2 aic:text-xs aic:in-data-[slot=button-group]:rounded-lg aic:has-data-[icon=inline-end]:pr-1.5 aic:has-data-[icon=inline-start]:pl-1.5 aic:[&_svg:not([class*='size-'])]:size-3",
        sm: "aic:h-7 aic:gap-1 aic:rounded-[min(var(--aic-radius-md),12px)] aic:px-2.5 aic:text-[0.8rem] aic:in-data-[slot=button-group]:rounded-lg aic:has-data-[icon=inline-end]:pr-1.5 aic:has-data-[icon=inline-start]:pl-1.5 aic:[&_svg:not([class*='size-'])]:size-3.5",
        lg: "aic:h-9 aic:gap-1.5 aic:px-2.5 aic:has-data-[icon=inline-end]:pr-2 aic:has-data-[icon=inline-start]:pl-2",
        icon: "aic:size-8",
        "icon-xs":
          "aic:size-6 aic:rounded-[min(var(--aic-radius-md),10px)] aic:in-data-[slot=button-group]:rounded-lg aic:[&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "aic:size-7 aic:rounded-[min(var(--aic-radius-md),12px)] aic:in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "aic:size-9"
      }
    },
    defaultVariants: {
      variant: "default",
      size: "default"
    }
  }
);

function BaseButton({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof baseButtonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(baseButtonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { BaseButton, baseButtonVariants };

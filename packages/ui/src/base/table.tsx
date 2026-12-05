"use client";

import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

function BaseTable({ className, ...props }: ComponentPropsWithRef<"table">) {
  return (
    <div
      data-slot="table-container"
      className="aic:relative aic:w-full aic:overflow-x-auto">
      <table
        data-slot="table"
        className={cn("aic:w-full aic:caption-bottom aic:text-sm", className)}
        {...props}
      />
    </div>
  );
}

function BaseTableHeader({
  className,
  ...props
}: ComponentPropsWithRef<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn("aic:[&_tr]:border-b", className)}
      {...props}
    />
  );
}

function BaseTableBody({
  className,
  ...props
}: ComponentPropsWithRef<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("aic:[&_tr:last-child]:border-0", className)}
      {...props}
    />
  );
}

function BaseTableFooter({
  className,
  ...props
}: ComponentPropsWithRef<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "aic:bg-muted/50 aic:border-t aic:font-medium aic:[&>tr]:last:border-b-0",
        className
      )}
      {...props}
    />
  );
}

function BaseTableRow({ className, ...props }: ComponentPropsWithRef<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "aic:hover:bg-muted/50 aic:has-aria-expanded:bg-muted/50 aic:data-[state=selected]:bg-muted aic:border-b aic:transition-colors",
        className
      )}
      {...props}
    />
  );
}

function BaseTableHead({ className, ...props }: ComponentPropsWithRef<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "aic:text-foreground aic:h-10 aic:px-2 aic:text-left aic:align-middle aic:font-medium aic:whitespace-nowrap aic:has-[[role=checkbox]]:pr-0",
        className
      )}
      {...props}
    />
  );
}

function BaseTableCell({ className, ...props }: ComponentPropsWithRef<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "aic:p-2 aic:align-middle aic:whitespace-nowrap aic:has-[[role=checkbox]]:pr-0",
        className
      )}
      {...props}
    />
  );
}

function BaseTableCaption({
  className,
  ...props
}: ComponentPropsWithRef<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("aic:text-muted-foreground aic:mt-4 aic:text-sm", className)}
      {...props}
    />
  );
}

export {
  BaseTable,
  BaseTableHeader,
  BaseTableBody,
  BaseTableFooter,
  BaseTableHead,
  BaseTableRow,
  BaseTableCell,
  BaseTableCaption
};

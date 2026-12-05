"use client";

import { useEffect, useState } from "react";
import * as Slider from "@radix-ui/react-slider";
import { AnimateNumber } from "motion-plus/react";
import { useMotionValue, useSpring, useVelocity } from "motion/react";

interface ImageGenCostSliderProps {
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  costPerImage?: number;
}

export function ImageGenCostSlider({
  value: initialValue,
  min = 1,
  max = 10,
  costPerImage = 0.04
}: ImageGenCostSliderProps) {
  const [value, setValue] = useState([initialValue]);
  const scaled = useMotionValue(scale(value?.[0] ?? initialValue));

  const velocity = useVelocity(scaled);
  const rotate = useSpring(velocity);

  useEffect(() => {
    if (!value?.[0]) return;
    console.log(value);

    scaled.set(scale(value[0]));
  }, [value, scaled]);

  // const handleValueChange = (newValue: number[]) => {
  //   if (!newValue?.[0]) return;
  //   onValueChange(newValue[0]);
  // };

  return (
    <div className="aic:space-y-2">
      <Slider.Root
        className="aic:relative aic:flex aic:h-5 aic:w-full aic:touch-none aic:items-center aic:select-none"
        onValueChange={setValue}
        value={value}
        defaultValue={[1]}
        min={min}
        max={max}
        step={1}>
        <Slider.Track className="aic:bg-muted-foreground aic:relative aic:h-0.75 aic:grow aic:rounded-full">
          <Slider.Range className="aic:bg-primary aic:absolute aic:h-full aic:rounded-full" />
        </Slider.Track>
        <Slider.Thumb
          className="aic:bg-primary aic:hover:bg-primary/90 aic:focus:ring-primary aic:focus:ring-offset-background aic:block aic:h-5 aic:w-5 aic:rounded-full aic:focus:ring-2 aic:focus:ring-offset-2 aic:focus:outline-none"
          aria-label="Image count">
          <div className="aic:absolute aic:top-[calc(-100%-12px)] aic:left-1/2 aic:flex aic:w-px aic:-translate-x-1/2 aic:items-center aic:justify-center">
            <AnimateNumber
              transition={{ duration: 0.2, ease: "easeOut" }}
              locales="en-US"
              className="aic:bg-background aic:text-foreground aic:block aic:size-5 aic:rounded aic:px-2 aic:py-1 aic:text-sm aic:font-medium aic:focus:[box-shadow:0_0_0_2px_#9911ff] aic:focus:outline-none"
              style={{ originX: 0.5, originY: 1.5, rotate: rotate.get() }}>
              {value as any}
            </AnimateNumber>
          </div>
        </Slider.Thumb>
      </Slider.Root>
      <div className="aic:text-muted-foreground aic:flex aic:items-center aic:justify-between aic:text-sm">
        <span className="aic:sr-only">Number of images</span>
        <AnimateNumber
          format={{
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
            currency: "USD",
            style: "currency"
          }}
          className={`aic:font-mono aic:font-[530] aic:tracking-[-0.04em] aic:tabular-nums aic:[font-variation-settings:"opsz"_30,"wght"_530]`}
          locales="en-US"
          transition={{
            visualDuration: 0.6,
            type: "spring",
            bounce: 0.25,
            opacity: { duration: 0.2, ease: "linear" }
          }}>
          {value?.[0] ? value[0] * costPerImage : costPerImage}
        </AnimateNumber>
      </div>
    </div>
  );
}

function scale(value: number, scaleBy = -0.1) {
  return value * scaleBy;
}

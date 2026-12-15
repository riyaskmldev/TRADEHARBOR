"use client";
import NextLink from "next/link";
import type { ComponentProps } from "react";
export default function AppLink(props: ComponentProps<typeof NextLink>) {
  return <NextLink {...props} />;
}

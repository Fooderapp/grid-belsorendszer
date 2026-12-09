"use client";
import * as React from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Placeholder } from "@tiptap/extensions";
import { Bold, Code2, Heading2, Heading3, Italic, Link2, List, ListOrdered, Quote, RemoveFormatting, Strikethrough, Underline } from "lucide-react";
import { cn } from "@/lib/utils";

function Tool({ on, active, label, children }: { on: () => void; active?: boolean; label: string; children: React.ReactNode }) {
  return (
    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={on} aria-label={label} title={label}
      className={cn("inline-flex size-8 items-center justify-center rounded-md hover:bg-accent [&_svg]:size-4", active && "bg-accent text-blue-600")}>
      {children}
    </button>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  const link = () => {
    const prev = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Link (https://…)", prev || "https://");
    if (url === null) return;
    if (!url || url === "https://") editor.chain().focus().unsetLink().run();
    else if (/^https?:\/\//.test(url)) editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  };
  const c = () => editor.chain().focus();
  return (
    <div className="flex flex-wrap gap-0.5 border-b p-1">
      <Tool label="Címsor" active={editor.isActive("heading", { level: 2 })} on={() => c().toggleHeading({ level: 2 }).run()}><Heading2 /></Tool>
      <Tool label="Alcím" active={editor.isActive("heading", { level: 3 })} on={() => c().toggleHeading({ level: 3 }).run()}><Heading3 /></Tool>
      <span className="mx-1 w-px bg-border" />
      <Tool label="Félkövér" active={editor.isActive("bold")} on={() => c().toggleBold().run()}><Bold /></Tool>
      <Tool label="Dőlt" active={editor.isActive("italic")} on={() => c().toggleItalic().run()}><Italic /></Tool>
      <Tool label="Aláhúzott" active={editor.isActive("underline")} on={() => c().toggleUnderline().run()}><Underline /></Tool>
      <Tool label="Áthúzott" active={editor.isActive("strike")} on={() => c().toggleStrike().run()}><Strikethrough /></Tool>
      <span className="mx-1 w-px bg-border" />
      <Tool label="Pontozott lista" active={editor.isActive("bulletList")} on={() => c().toggleBulletList().run()}><List /></Tool>
      <Tool label="Számozott lista" active={editor.isActive("orderedList")} on={() => c().toggleOrderedList().run()}><ListOrdered /></Tool>
      <Tool label="Idézet" active={editor.isActive("blockquote")} on={() => c().toggleBlockquote().run()}><Quote /></Tool>
      <Tool label="Kódblokk" active={editor.isActive("codeBlock")} on={() => c().toggleCodeBlock().run()}><Code2 /></Tool>
      <Tool label="Link" active={editor.isActive("link")} on={link}><Link2 /></Tool>
      <span className="mx-1 w-px bg-border" />
      <Tool label="Formázás törlése" on={() => c().unsetAllMarks().clearNodes().run()}><RemoveFormatting /></Tool>
    </div>
  );
}

export function RichEditor({ value, onChange }: { value: string; onChange: (html: string) => void }) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false, autolink: true, protocols: ["https", "http"] } }),
      Placeholder.configure({ placeholder: "Mit kell csinálni, milyen formátumban, mire figyeljen…" }),
    ],
    content: value || "",
    editorProps: { attributes: { class: "brief px-3 py-2 text-sm" } },
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? "" : editor.getHTML()),
  });
  return (
    <div className="rounded-md border border-input shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
      {editor && <Toolbar editor={editor} />}
      <div className="max-h-80 overflow-y-auto"><EditorContent editor={editor} /></div>
    </div>
  );
}

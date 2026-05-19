"use client";

import { useState, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Upload, Copy, Trash2, CheckSquare, XSquare, ImagePlus } from "lucide-react";

interface ImageItem {
  id: string;
  file: File;
  url: string;
  name: string;
  selected: boolean;
}

export default function Home() {
  const [images, setImages] = useState<ImageItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isCopying, setIsCopying] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const addFiles = useCallback((files: FileList | File[]) => {
    const arr = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (!arr.length) return toast.error("No image files");
    const items: ImageItem[] = arr.map((f) => ({
      id: crypto.randomUUID(),
      file: f,
      url: URL.createObjectURL(f),
      name: f.name,
      selected: false,
    }));
    setImages((p) => [...p, ...items]);
    toast.success(`Loaded ${arr.length} image(s)`);
  }, []);

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files) {
        addFiles(e.target.files);
        e.target.value = "";
      }
    },
    [addFiles]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
    },
    [addFiles]
  );

  const toggleSelect = useCallback(
    (id: string) =>
      setImages((p) =>
        p.map((i) => (i.id === id ? { ...i, selected: !i.selected } : i))
      ),
    []
  );

  const selectAll = useCallback(
    () => setImages((p) => p.map((i) => ({ ...i, selected: true }))),
    []
  );

  const deselectAll = useCallback(
    () => setImages((p) => p.map((i) => ({ ...i, selected: false }))),
    []
  );

  const removeSelected = useCallback(() => {
    setImages((p) => {
      p.filter((i) => i.selected).forEach((i) => URL.revokeObjectURL(i.url));
      return p.filter((i) => !i.selected);
    });
  }, []);

  const removeAll = useCallback(() => {
    setImages((p) => {
      p.forEach((i) => URL.revokeObjectURL(i.url));
      return [];
    });
  }, []);

  /**
   * Copy selected images via server-side PowerShell.
   * Server saves images to temp folder, then PowerShell writes
   * CF_HDROP (file drop list) to Windows clipboard — exactly
   * what Explorer does when you Ctrl+C files.
   */
  const copySelected = useCallback(async () => {
    const selected = images.filter((i) => i.selected);
    if (!selected.length) return toast.error("No images selected");

    setIsCopying(true);

    try {
      // Convert each image to PNG File via canvas (ensure .png format)
      const formData = new FormData();

      for (const img of selected) {
        // Load image into canvas and export as PNG
        const pngFile = await new Promise<File>((resolve, reject) => {
          const el = new Image();
          el.crossOrigin = "anonymous";
          el.onload = () => {
            const c = document.createElement("canvas");
            c.width = el.naturalWidth;
            c.height = el.naturalHeight;
            c.getContext("2d")!.drawImage(el, 0, 0);
            c.toBlob(
              (blob) => {
                if (blob) {
                  const name = img.name.replace(/\.[^.]+$/, "") + ".png";
                  resolve(new File([blob], name, { type: "image/png" }));
                } else {
                  reject(new Error("toBlob failed"));
                }
              },
              "image/png"
            );
          };
          el.onerror = () => reject(new Error("Image load failed"));
          el.src = img.url;
        });

        formData.append("images", pngFile);
      }

      // Send to server
      const res = await fetch("/api/copy", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Server error");
      }

      toast.success(
        `✅ ${data.count} images copied! Paste (Ctrl+V) into Messenger.`,
        { duration: 5000 }
      );
    } catch (err: any) {
      console.error("Copy failed:", err);
      toast.error("Copy failed: " + (err.message || "Unknown error"), {
        duration: 8000,
      });
    } finally {
      setIsCopying(false);
    }
  }, [images]);

  const sel = images.filter((i) => i.selected).length;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="border-b bg-card sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center gap-2">
          <ImagePlus className="h-6 w-6 text-primary" />
          <h1 className="text-xl font-bold">Multi Image Paster</h1>
          {sel > 0 && (
            <Badge variant="secondary" className="ml-2">
              {sel} selected
            </Badge>
          )}
        </div>
      </header>

      <div className="border-b bg-card/50 sticky top-[57px] z-10">
        <div className="max-w-7xl mx-auto px-4 py-2 flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="h-4 w-4 mr-1" />
            Load
          </Button>
          <div className="h-5 w-px bg-border" />
          <Button
            variant="outline"
            size="sm"
            onClick={selectAll}
            disabled={!images.length}
          >
            <CheckSquare className="h-4 w-4 mr-1" />
            All
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={deselectAll}
            disabled={!sel}
          >
            <XSquare className="h-4 w-4 mr-1" />
            None
          </Button>
          <div className="h-5 w-px bg-border" />
          <Button
            variant="destructive"
            size="sm"
            onClick={removeSelected}
            disabled={!sel}
          >
            <Trash2 className="h-4 w-4 mr-1" />
            Remove
          </Button>
          <div className="flex-1" />
          <Button
            size="sm"
            onClick={copySelected}
            disabled={!sel || isCopying}
            className="min-w-[120px]"
          >
            <Copy className="h-4 w-4 mr-1" />
            {isCopying ? "Copying..." : sel ? `Copy ${sel}` : "Copy"}
          </Button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={handleFileInput}
      />

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-6">
        {!images.length ? (
          <div
            className={`border-2 border-dashed rounded-xl p-16 text-center transition-colors ${
              isDragging
                ? "border-primary bg-primary/5"
                : "border-muted-foreground/25"
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
          >
            <ImagePlus className="h-16 w-16 mx-auto text-muted-foreground/50 mb-4" />
            <p className="text-lg font-medium text-muted-foreground mb-2">
              Drag & drop images here
            </p>
            <p className="text-sm text-muted-foreground/70 mb-4">JPG, PNG</p>
            <Button
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-4 w-4 mr-2" />
              Browse
            </Button>
          </div>
        ) : (
          <div
            className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3"
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
          >
            {images.map((img) => (
              <div
                key={img.id}
                className={`group relative rounded-lg overflow-hidden border-2 cursor-pointer transition-all hover:shadow-md ${
                  img.selected
                    ? "border-primary ring-2 ring-primary/30"
                    : "border-transparent hover:border-muted-foreground/20"
                }`}
                onClick={() => toggleSelect(img.id)}
              >
                <div
                  className={`absolute top-2 left-2 z-10 transition-opacity ${
                    img.selected
                      ? "opacity-100"
                      : "opacity-0 group-hover:opacity-100"
                  }`}
                >
                  <Checkbox
                    checked={img.selected}
                    onCheckedChange={() => toggleSelect(img.id)}
                    className="bg-white/90 border-gray-300 shadow-sm h-5 w-5"
                    onClick={(e) => e.stopPropagation()}
                  />
                </div>
                {img.selected && (
                  <div className="absolute top-2 right-2 z-10">
                    <Badge className="text-xs px-1.5 py-0.5">✓</Badge>
                  </div>
                )}
                <div className="aspect-square bg-muted">
                  <img
                    src={img.url}
                    alt={img.name}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                </div>
                <div className="px-2 py-1.5 bg-card/90 backdrop-blur-sm">
                  <p className="text-xs text-muted-foreground truncate">
                    {img.name}
                  </p>
                </div>
              </div>
            ))}
            <div
              className={`aspect-square rounded-lg border-2 border-dashed flex flex-col items-center justify-center cursor-pointer transition-colors ${
                isDragging
                  ? "border-primary bg-primary/5"
                  : "border-muted-foreground/20 text-muted-foreground/50"
              }`}
              onClick={() => fileInputRef.current?.click()}
            >
              <ImagePlus className="h-8 w-8 mb-1" />
              <span className="text-xs">Add</span>
            </div>
          </div>
        )}
      </main>

      <footer className="border-t">
        <div className="max-w-7xl mx-auto px-4 py-3 text-xs text-muted-foreground text-center">
          Select → <strong>Copy</strong> → Messenger → <strong>Ctrl+V</strong>
          <br />
          <span className="text-muted-foreground/60">
            Uses Windows clipboard (same as Explorer)
          </span>
        </div>
      </footer>
    </div>
  );
}

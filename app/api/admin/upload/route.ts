import { NextRequest, NextResponse } from "next/server"
import { writeFile, mkdir } from "fs/promises"
import path from "path"
import { verifyAdminAuth } from "@/lib/supabase/admin-auth"

export async function POST(request: NextRequest) {
  try {
    // 1. Verify admin authentication
    const auth = await verifyAdminAuth()
    if (!auth.isAuthenticated || !auth.isAdmin) {
      return NextResponse.json(
        { error: "Accès refusé. Vous devez être connecté en tant qu'administrateur." },
        { status: 403 }
      )
    }

    // 2. Parse multipart FormData
    const formData = await request.formData()
    const files = formData.getAll("files") as File[]
    const singleFile = formData.get("file") as File | null

    const filesToProcess: File[] =
      files.length > 0 ? files : singleFile ? [singleFile] : []

    if (filesToProcess.length === 0) {
      return NextResponse.json(
        { error: "Aucun fichier reçu dans la requête." },
        { status: 400 }
      )
    }

    const uploadDir = path.join(process.cwd(), "public", "uploads", "products")
    await mkdir(uploadDir, { recursive: true })

    const uploadedUrls: { url: string; fileName: string; originalName: string }[] = []

    for (const file of filesToProcess) {
      // Validate file type
      if (!file.type || !file.type.startsWith("image/")) {
        continue
      }

      // File size constraint (10 MB max)
      if (file.size > 10 * 1024 * 1024) {
        return NextResponse.json(
          { error: `Le fichier "${file.name}" dépasse la limite maximale de 10 Mo.` },
          { status: 400 }
        )
      }

      const bytes = await file.arrayBuffer()
      const buffer = Buffer.from(bytes)

      // Sanitize extension and base filename
      const ext = path.extname(file.name).toLowerCase() || ".webp"
      const rawBase = path.basename(file.name, ext)
      const cleanBase = rawBase
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9_-]/g, "-")
        .replace(/-+/g, "-")
        .slice(0, 40)

      const uniqueName = `${Date.now()}-${Math.random().toString(36).substring(2, 6)}-${cleanBase}${ext}`
      const destinationPath = path.join(uploadDir, uniqueName)

      await writeFile(destinationPath, buffer)

      uploadedUrls.push({
        url: `/uploads/products/${uniqueName}`,
        fileName: uniqueName,
        originalName: file.name,
      })
    }

    if (uploadedUrls.length === 0) {
      return NextResponse.json(
        { error: "Aucun fichier image valide n'a pu être traité." },
        { status: 400 }
      )
    }

    return NextResponse.json({
      success: true,
      files: uploadedUrls,
    })
  } catch (error: any) {
    console.error("Upload API Error:", error)
    return NextResponse.json(
      { error: error?.message || "Une erreur est survenue lors de l'enregistrement du fichier." },
      { status: 500 }
    )
  }
}

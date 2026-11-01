export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  try {
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = filename
    anchor.click()
  } finally {
    // 浏览器在触发下载后消费 URL；下一任务再释放，触发失败也不遗留临时内容。
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }
}

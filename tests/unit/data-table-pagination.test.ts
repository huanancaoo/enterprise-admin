import { describe, expect, it } from "vitest"
import { getPaginationSearch } from "../../packages/ui/src/data-table/data-table-pagination"

describe("服务端表格分页与 URL 页码", () => {
  it.each([
    { pageIndex: 0, expectedPage: 1 },
    { pageIndex: 4, expectedPage: 5 },
  ])(
    "将第 $pageIndex 个表格页转换为第 $expectedPage 页",
    ({ pageIndex, expectedPage }) => {
      expect(
        getPaginationSearch(
          { pageIndex: 2, pageSize: 20 },
          { pageIndex, pageSize: 20 }
        )
      ).toEqual({ page: expectedPage, pageSize: 20 })
    }
  )

  it("函数更新收到当前表格页，翻页不改变每页条数", () => {
    expect(
      getPaginationSearch({ pageIndex: 2, pageSize: 20 }, (current) => ({
        ...current,
        pageIndex: current.pageIndex + 1,
      }))
    ).toEqual({ page: 4, pageSize: 20 })
  })

  it("修改每页条数后回到首页，不采用表格按旧行偏移推算的页码", () => {
    expect(
      getPaginationSearch(
        { pageIndex: 6, pageSize: 20 },
        { pageIndex: 2, pageSize: 50 }
      )
    ).toEqual({ page: 1, pageSize: 50 })
  })
})

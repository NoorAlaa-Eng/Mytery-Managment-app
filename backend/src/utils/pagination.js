const MAX_PAGE_SIZE = 100;

function getPagination(query = {}) {
  const rawPage = Number.parseInt(query.page, 10);
  const rawSize = Number.parseInt(query.pageSize, 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const pageSize = Number.isFinite(rawSize) && rawSize > 0 ? Math.min(rawSize, MAX_PAGE_SIZE) : 20;

  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

function paginationMeta(total, page, pageSize) {
  return { page, pageSize, total, totalPages: pageSize > 0 ? Math.ceil(total / pageSize) : 0 };
}

module.exports = { getPagination, paginationMeta, MAX_PAGE_SIZE };

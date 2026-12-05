const notFound = (req, res, next) => {
    res.status(404);
    next(new Error('Not found'));
};
const errorHandler = (err, req, res, next) => {
    if (res.headersSent) return next(err);
    const supplied = err.status || err.statusCode;
    let status = Number.isInteger(supplied) && supplied >= 400 && supplied < 600 ? supplied : res.statusCode >= 400 ? res.statusCode : 500;
    if (err.name === 'MulterError') status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    if (err.message === 'Only .pdf files are allowed!') status = 415;
    if (err.message === 'CORS origin not allowed') status = 403;
    if (status >= 500) console.error('Request failed:', err.code || err.name);
    const messages = {400:'Invalid request.',403:'Request not allowed.',404:'Not found.',413:'Request too large.',415:'Unsupported file type.'};
    return res.status(status).json({message: messages[status] || (status >= 500 ? 'An unexpected server error occurred.' : 'Request failed.')});
};
module.exports = {notFound,errorHandler};

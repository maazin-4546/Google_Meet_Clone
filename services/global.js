const mongoose = require("mongoose");

/* ================================
   FIND OPERATIONS
================================ */

const applyPopulate = (query, populate) => {
    if (!populate) return query;
    if (Array.isArray(populate)) return query.populate(populate);
    return query.populate(populate);
};

// Find One 
exports.findOne = async ({ model, filter = {}, projection = {}, options = {} }) => {
    const { populate, ...mongooseOptions } = options || {};
    const q = model.findOne(filter, projection, mongooseOptions);
    return await applyPopulate(q, populate);
};

// Find By ID
exports.findById = async ({ model, id, projection = {}, options = {} }) => {
    const { populate, ...mongooseOptions } = options || {};
    const q = model.findById(id, projection, mongooseOptions);
    return await applyPopulate(q, populate);
};

// Find Many
exports.findMany = async ({ model, filter = {}, projection = {}, options = {} }) => {
    const { populate, ...mongooseOptions } = options || {};
    const q = model.find(filter, projection, mongooseOptions);
    return await applyPopulate(q, populate);
};

/* ================================
   CREATE OPERATIONS
================================ */

// Create One
exports.create = async ({ model, data }) => {
    return await model.create(data);
};

// Create Many
exports.createMany = async ({ model, dataArray, options = {} }) => {
    return await model.insertMany(dataArray, options);
};

/* ================================
   UPDATE OPERATIONS
================================ */

// Update One (returns old doc by default)
exports.updateOne = async ({ model, filter, update, options = { returnDocument: "after" } }) => {
    return await model.findOneAndUpdate(filter, update, options);
};

// Update By ID
exports.updateById = async ({ model, id, update, options = {} }) => {
    const mergedOptions = {
        returnDocument: "after",
        ...options,
    };

    if (mergedOptions.new === true && !options.returnDocument) {
        mergedOptions.returnDocument = "after";
    }

    delete mergedOptions.new;

    return await model.findByIdAndUpdate(id, update, mergedOptions);
};

// Update Many
exports.updateMany = async ({ model, filter, update, options = {} }) => {
    return await model.updateMany(filter, update, options);
};

/* ================================
   DELETE OPERATIONS
================================ */

// Delete One
exports.deleteOne = async ({ model, filter }) => {
    return await model.findOneAndDelete(filter);
};

// Delete By ID
exports.deleteById = async ({ model, id }) => {
    return await model.findByIdAndDelete(id);
};

// Delete Many
exports.deleteMany = async ({ model, filter }) => {
    return await model.deleteMany(filter);
};

/* ================================
   UPSERT
================================ */

exports.upsert = async ({ model, filter, update }) => {
    return await model.findOneAndUpdate(
        filter,
        update,
        { new: true, upsert: true }
    );
};

/* ================================
   COUNT / AGGREGATE
================================ */

// Count Documents
exports.count = async ({ model, filter = {} }) => {
    return await model.countDocuments(filter);
};

// Aggregate
exports.aggregate = async ({ model, pipeline = [] }) => {
    return await model.aggregate(pipeline);
};


/* ================================
   TRANSACTIONS
================================ */

exports.transaction = async (callback) => {
    exports.session = await mongoose.startSession();
    session.startTransaction();
    try {
        exports.result = await callback(session);
        await session.commitTransaction();
        session.endSession();
        return result;
    } catch (error) {
        await session.abortTransaction();
        session.endSession();
        throw error;
    }
};

/* ================================
   RAW NATIVE QUERY
================================ */

// Access Native Collection
exports.nativeCollection = (model) => {
    return model.collection;
};
import Product from "../models/Product.js";
import InventoryHistory from "../models/InventoryHistory.js";

// @desc    Process product exchange
// @route   POST /api/exchanges
// @access  Private/Admin
export const processExchange = async (req, res) => {
  const { oldProduct, newProduct, invoiceNumber, reason } = req.body;

  if (!oldProduct || !newProduct || !invoiceNumber) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  // Validate products and variants exist
  const oldProd = await Product.findById(oldProduct.productId);
  const newProd = await Product.findById(newProduct.productId);

  if (!oldProd || !newProd) {
    return res.status(404).json({ message: "Product not found" });
  }

  const oldVariant = oldProd.variants.find(
    (v) => v.size === oldProduct.size && (v.color || null) === (oldProduct.color || null)
  );
  const newVariant = newProd.variants.find(
    (v) => v.size === newProduct.size && (v.color || null) === (newProduct.color || null)
  );

  if (!oldVariant || !newVariant) {
    return res.status(400).json({ message: "Product variant not found" });
  }

  // Check if new product has enough stock
  if (newVariant.currentStock < newProduct.quantity) {
    return res.status(400).json({
      message: `Insufficient stock for ${newProd.name} ${newProduct.size}. Available: ${newVariant.currentStock}`,
    });
  }

  // Process exchange:
  // 1. Add old product back to inventory (customer returns it)
  const oldBeforeQty = oldVariant.currentStock;
  oldVariant.currentStock += Number(oldProduct.quantity);
  oldVariant.totalAdded += Number(oldProduct.quantity);
  const oldAfterQty = oldVariant.currentStock;

  // 2. Remove new product from inventory (customer receives it)
  const newBeforeQty = newVariant.currentStock;
  newVariant.currentStock -= Number(newProduct.quantity);
  newVariant.totalSold += Number(newProduct.quantity);
  const newAfterQty = newVariant.currentStock;

  await oldProd.save();
  await newProd.save();

  // Create inventory history records for both movements
  const oldProductDetails = `${oldProd.name} ${oldProduct.size}${oldProduct.color ? " · " + oldProduct.color : ""}`;
  const newProductDetails = `${newProd.name} ${newProduct.size}${newProduct.color ? " · " + newProduct.color : ""}`;

  // Record 1: Old product returned (increases inventory)
  await InventoryHistory.create({
    date: new Date(),
    product: oldProd._id,
    productName: oldProd.name,
    size: oldProduct.size,
    color: oldProduct.color || null,
    type: "EXCHANGE",
    beforeQuantity: oldBeforeQty,
    changedQuantity: Number(oldProduct.quantity),
    afterQuantity: oldAfterQty,
    updatedBy: req.user._id,
    invoiceNumber,
    exchangedFrom: newProd._id,
    exchangedFromDetails: newProductDetails,
    reason: reason || `Exchanged from ${newProductDetails}`,
    remarks: `Customer returned - Exchanged for ${newProductDetails}`,
  });

  // Record 2: New product issued (decreases inventory)
  await InventoryHistory.create({
    date: new Date(),
    product: newProd._id,
    productName: newProd.name,
    size: newProduct.size,
    color: newProduct.color || null,
    type: "EXCHANGE",
    beforeQuantity: newBeforeQty,
    changedQuantity: -Number(newProduct.quantity),
    afterQuantity: newAfterQty,
    updatedBy: req.user._id,
    invoiceNumber,
    exchangedFrom: oldProd._id,
    exchangedFromDetails: oldProductDetails,
    reason: reason || `Exchanged to ${oldProductDetails}`,
    remarks: `Customer received - Exchanged from ${oldProductDetails}`,
  });

  res.status(201).json({
    message: "Exchange processed successfully",
    exchange: {
      returned: oldProductDetails,
      issued: newProductDetails,
      invoiceNumber,
    },
  });
};

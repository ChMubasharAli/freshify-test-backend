const mongoose=require('mongoose')

const unavailabilitySchema=new mongoose.Schema({
    professionalId:{
        type:mongoose.Schema.Types.ObjectId,
        ref:'User',
        required:true
    },
    date:{
        type:Date,
        required:true,
    },
    startTime: {
        type: String, // Format "HH:mm"
        required: true,
      },
      endTime: {
        type: String, // Format "HH:mm"
        required: true,
      },
    }, {
      timestamps: true,  // Optional: To track creation and updates
    });
    
    const Unavailability = mongoose.model('Unavailability', unavailabilitySchema);
    
    module.exports = Unavailability;
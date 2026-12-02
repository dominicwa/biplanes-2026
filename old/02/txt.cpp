// txt.cpp: implementation of the txt class.
//
//////////////////////////////////////////////////////////////////////

#include "txt.h"

#include <stdlib.h>
#include <string.h>
#include <math.h>

#include "SDL_Image.h"

//////////////////////////////////////////////////////////////////////
// Construction/Destruction
//////////////////////////////////////////////////////////////////////

txt::txt(SDL_Surface *surface)
{
	draw_surface  = surface;			// Setup pointer to the draw surface.

	max_buffer	  = 4096;				// Buffer size (bytes) - ('\0' inc) [LIMIT 65535 (unsigned int)]
	map			  = " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~";

	num_letters	  = 0;
	alpha		  = 255;				// No alpha-transparency.

	buffer_set	  = false;
	trans_set	  = false;
	crop_set	  = false;
	text_built	  = false;
}

txt::~txt()
{

	if (num_letters > 0)
	{
		for (int i = 0; i < num_letters; i ++)
		{
			SDL_FreeSurface(letters[i]);
		}
	}

	if (text_built) 
	{
		SDL_FreeSurface(original);
		SDL_FreeSurface(word);
	}

}

//////////////////////////////////////////////////////////////////////
// Public Member Functions
//////////////////////////////////////////////////////////////////////

void txt::LoadMap(char *filename, int l_horiz, int l_vert)
{

	SDL_Surface *letter_map;		// To store a large image containing all the letters.
	SDL_Rect	l_position;			// A section of letter_map containing a single ascii character.

	//if ((letter_map = SDL_LoadBMP(filename)) != NULL) <- Use if no SDL_Image library!
	if ((letter_map = IMG_Load(filename)) != NULL)
	{

		num_letters		= l_horiz * l_vert;

		// Width and height of each frame forced to be the same.
		// *Floor* calculation to ensure position stays inside letter_map boundary.
		l_position.w	= int(floor(double(letter_map->w / l_horiz)));
		l_position.h	= int(floor(double(letter_map->h / l_vert)));

		letters			= (SDL_Surface **) malloc (num_letters * sizeof(SDL_Surface));

		int p			= 0;									// Pointer to letters array position.

		for (int y = 0; y < letter_map->h; y+=l_position.h)		// Move through rows.
		{
			for (int x = 0; x < letter_map->w; x+=l_position.w) // Move through columns.
			{

				l_position.x = x;								// Move the rectangle section over the next letter.
				l_position.y = y;

				// Create new surface in letters array.
				letters[p]	= SDL_CreateRGBSurface(letter_map->flags,
												   l_position.w,
												   l_position.h, 
												   letter_map->format->BitsPerPixel,
												   letter_map->format->Rmask,
												   letter_map->format->Gmask,
												   letter_map->format->Bmask,
												   letter_map->format->Amask);

				// Blits section of letter_map into letter array.
				SDL_BlitSurface(letter_map, &l_position, letters[p], NULL);

				p++;
			}
		}

		SDL_FreeSurface(letter_map);
	}

}

void txt::SetBufferText(char *text, int trim_place)
{
	unsigned int length  = strlen(text);

	if (length+1 > max_buffer)	// If the amount of text is bigger than the buffer size.
	{
		buffer = (char *) malloc (max_buffer * sizeof(char));
		
		if (trim_place == 0)
		{
			int offset = (length+1) - max_buffer;					// Cut-off start.
			for (unsigned int i = 0; i < max_buffer; i++)
			{
				buffer[i] = text[i+offset];
			}
		}

		if (trim_place == 1)
		{
			for (unsigned int i = 0; i < max_buffer; i++)			// Cut-off end.
			{
				buffer[i] = text[i];
			}
		}
	}
	else
	{
		buffer = text;
	}

	buffer_set = true;
}

void txt::AddBufferText(char *text, int add_place)
{
	if (buffer_set)
	{

		unsigned int length	   = strlen(text);
		unsigned int buff_size = strlen(buffer) + 1;

		if (add_place == 0)
		{
			if (length+buff_size > max_buffer)
			{
				RemBufferText((length+buff_size)-max_buffer, 1);
			}

			char *copy = (char *) malloc (buff_size+length * sizeof(char));		// Add @ start.
			strncpy(copy, text, length+1);
			strcat(copy, buffer);
			buffer = copy;
		}

		if (add_place == 1)
		{
			if (length+buff_size > max_buffer)
			{
				RemBufferText((length+buff_size)-max_buffer, 0);
			}

			char *copy = (char *) malloc (buff_size+length * sizeof(char));		// Add @ end.
			strncpy(copy, buffer, buff_size);
			strcat(copy, text);
			buffer = copy;
		}

	}
}

void txt::InsBufferText(char *text, unsigned int position, int trim_place)
{
	if (buffer_set)
	{
		
		unsigned int length	   = strlen(text);
		unsigned int buff_size = strlen(buffer) + 1;

		if (position <= buff_size)
		{

			if (trim_place == 0)					// Cut-off start.
			{
				if (position == 0)					// Insert @ start.
				{
					char *copy = (char *) malloc (buff_size * sizeof(char));
					strncpy(copy, buffer, buff_size);
					SetBufferText("", 0);
					AddBufferText(text, 1);
					AddBufferText(copy, 1);
				}
				else if (position == buff_size)		// Insert @ end.
				{
					AddBufferText(text, 1);
				}
				else								// Insert @ position.
				{
					char *left_text  = (char *) malloc (position+1 * sizeof(char));
					char *right_text = (char *) malloc (buff_size-position * sizeof(char));

					strncpy(left_text, buffer, position);
					left_text[position] = '\0';

					for (unsigned int i = position; i <= buff_size; i++)
					{
						right_text[i-position] = buffer[i];
					}

					SetBufferText("", 0);
					AddBufferText(left_text, 1);
					AddBufferText(text, 1);
					AddBufferText(right_text, 1);
				}
			}

			if (trim_place == 1)					// Cut-off end.
			{
				if (position == 0)					// Insert @ start.
				{
					AddBufferText(text, 0);
				}
				else if (position == buff_size)		// Insert @ end.
				{
					char *copy = (char *) malloc (buff_size * sizeof(char));
					strncpy(copy, buffer, buff_size);
					SetBufferText("", 0);
					AddBufferText(text, 0);
					AddBufferText(copy, 0);
				}
				else								// Insert @ position.
				{
					char *left_text  = (char *) malloc (position+1 * sizeof(char));
					char *right_text = (char *) malloc (buff_size-position * sizeof(char));

					strncpy(left_text, buffer, position);
					left_text[position] = '\0';

					for (unsigned int i = position; i <= buff_size; i++)
					{
						right_text[i-position] = buffer[i];
					}

					SetBufferText("", 0);
					AddBufferText(right_text, 0);
					AddBufferText(text, 0);
					AddBufferText(left_text, 0);
				}
			}

		}

	}
}

void txt::RemBufferText(unsigned int num_chars, int from)
{
	if (buffer_set)
	{
		unsigned int buff_size = strlen(buffer) + 1;

		if (num_chars > 0 && num_chars < buff_size)
		{
			if (from == 0)
			{
				char *copy = (char *) malloc ((buff_size-num_chars) * sizeof(char));	// From start.
				for (unsigned i = 0; i < (buff_size-num_chars); i++)
				{
					copy[i] = buffer[i + num_chars];
				}
				buffer = copy;
			}

			if (from == 1)
			{
				char *copy = (char *) malloc ((buff_size-num_chars) * sizeof(char));	// From end.
				strncpy(copy, buffer, buff_size-num_chars-1);
				copy[buff_size-num_chars-1] = '\0';
				buffer = copy;
			}
		}
	}
}

void txt::RemBufferLine(int from)
{
	if (buffer_set)
	{
		unsigned int buff_size = strlen(buffer) + 1;
		unsigned int marker;

		if (from == 0)
		{
			for (unsigned int i = 0; i < buff_size; i++)	// From start.
			{
				if (buffer[i] == '\n')
				{
					marker = i;
					i = buff_size-1;
				}
			}
			RemBufferText(marker+1, 0);
		}

		if (from == 1)
		{
			for (unsigned int i = buff_size; i > 0; i--)	// From end.
			{
				if (buffer[i-1] == '\n')	// (Offset of 1 used to maintain use of unsigned ints.)
				{
					marker = i-1;
					i = 1;
				}
			}
			RemBufferText(buff_size-(marker+1), 1);
		}
	}
}

void txt::WrapBufferText(unsigned int max_width, int trim_place)
{
	if (buffer_set)
	{
		unsigned int length	= strlen(buffer);
		unsigned int width  = 0;
		char *newline		= "\n";
		
		for (unsigned int i = 0; i < length; i++)
		{
			if (buffer[i] == '\n')
			{
				width = 0;
			}
			else
			{
				width++;
			}

			if (width >= max_width)
			{
				InsBufferText(newline, i, trim_place);
				width = 0;
			}
		}
	}
}

void txt::SetDrawTransCol(int r, int g, int b)
{
	if (r >= 0 && r <= 255 &&
		g >= 0 && g <= 255 &&
		b >= 0 && b <= 255)
	{
		trans_rgb[0] = r;
		trans_rgb[1] = g;
		trans_rgb[2] = b;
		trans_set    = true;
	}
}

void txt::SetTransparency(unsigned int amount)
{
	if (amount <= 255) {alpha = amount;}
}

void txt::SetDrawCropSize(int x, int y, int w, int h)
{
	crop.x   = x;
	crop.y   = y;
	crop.w   = w;
	crop.h	 = h;
	crop_set = true;
}

void txt::Draw(int x, int y)
{
	RestoreOriginal();
	BuildBufferText(x, y);
	BackupDrawSurface();
	DrawBufferText();
	UpdateDrawSurface();
}

void txt::Clear()
{
	RestoreOriginal();
	UpdateDrawSurface();
}

int  txt::GetLetterWidth()
{
	if (num_letters > 0)
	{
		return letters[0]->w;
	}
	
	return -1;
}

int  txt::GetLetterHeight()
{
	if (num_letters > 0)
	{
		return letters[0]->h;
	}
	
	return -1;
}

//////////////////////////////////////////////////////////////////////
// Private Member Functions
//////////////////////////////////////////////////////////////////////

void txt::RestoreOriginal()
{
	if (text_built)
	{
		SDL_BlitSurface(original, NULL, draw_surface, &position);
	}
}

void txt::BuildBufferText(int x, int y)
{

	int num_maps		= int (strlen(map));
	int space_pos		= FindCharInMap(' ');
	unsigned int length	= strlen(buffer);

	if (buffer_set &&
		num_letters >= num_maps &&
		length > 0 &&
		space_pos != -1)
	{
		
		// Determine rows & columns text will occupy.

		int rows, cols;
		int max_cols = 0;
		rows = cols  = 1;

		for (unsigned int i = 0; i < length; i++)
		{
			if (buffer[i] == '\n')
			{
				rows++;
				if (max_cols > cols) 
				{
					cols = max_cols;
				}
				max_cols = 0;
			}
			else
			{
				max_cols++;
			}
		}

		if (max_cols > cols) {cols = max_cols;}

		// Setup surfaces and positions.

		position.x = x;	
		position.y = y;
		position.w = (letters[0]->w * cols);
		position.h = (letters[0]->h * rows);
						
		if (text_built)
		{
			SDL_FreeSurface(original);		// Free up the memory if being use already!
			SDL_FreeSurface(word);
		}

		original	 = SDL_CreateRGBSurface(draw_surface->flags,position.w,position.h,draw_surface->format->BitsPerPixel,draw_surface->format->Rmask,draw_surface->format->Gmask,draw_surface->format->Bmask,draw_surface->format->Amask);
		word		 = SDL_CreateRGBSurface(letters[0]->flags,position.w,position.h,letters[0]->format->BitsPerPixel,letters[0]->format->Rmask,letters[0]->format->Gmask,letters[0]->format->Bmask,letters[0]->format->Amask);

		// Draw letters from letter array onto word surface.

		unsigned int map_pos;
		int num_line	= 0;
		SDL_Rect joiner = {0,0,letters[0]->w,letters[0]->h};	// Initial position to place a letter on the word surface.

		for (unsigned int j = 0; j < length; j++)
		{

			map_pos = FindCharInMap(buffer[j]);

			if (buffer[j] == '\n')
			{
				for (int k = 0; k < cols - num_line; k++)
				{
					SDL_BlitSurface(letters[space_pos], NULL, word, &joiner);
					joiner.x += letters[0]->w;
				}

				joiner.x  = 0;				// Move back to left/beginning of surface.
				joiner.y += letters[0]->h;	// Move down a line (= letter height).

				num_line  = 0;
			}
			else
			{
				if (map_pos == -1)
				{ 
					map_pos = 0;
				}

				SDL_BlitSurface(letters[map_pos], NULL, word, &joiner);
				joiner.x += letters[map_pos]->w;

				num_line++;
			}

		}

		// Fill no-letter gaps (in case final character is '\n').
		for (int k = 0; k < cols - num_line; k++)
		{
			SDL_BlitSurface(letters[space_pos], NULL, word, &joiner);
			joiner.x += letters[0]->w;
		}

		// Set the word surface transparent colour and alpha-transparency.
		if (trans_set) 
		{
			SDL_SetColorKey(word, SDL_SRCCOLORKEY, SDL_MapRGB(word->format,trans_rgb[0],trans_rgb[1],trans_rgb[2]));
		}

		SDL_SetAlpha(word, SDL_SRCALPHA, alpha);

		text_built = true;
	}
}

void txt::BackupDrawSurface()
{
	if (text_built)
	{
		SDL_BlitSurface(draw_surface, &position, original, NULL);
	}
}

void txt::DrawBufferText()
{
	if (text_built)
	{
		if (crop_set)
		{
			SDL_BlitSurface(word, &crop, draw_surface, &position);
		}
		else
		{
			SDL_BlitSurface(word, NULL, draw_surface, &position);
		}
	}
}

void txt::UpdateDrawSurface()
{
	if (text_built)
	{
		SDL_UpdateRects(draw_surface, 1, &position);
	}
}

int  txt::FindCharInMap(char c)
{
	unsigned int num_maps = strlen(map);

	for (unsigned int i = 0; i < num_maps; i++)
	{
		if (map[i] == c) {return i;}
	}

	return -1;	// Shouldn't get here!
}